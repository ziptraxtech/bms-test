"""Passive analysis of a CAN capture. Reads frames only; nothing here transmits."""
import statistics
from collections import defaultdict
from datetime import datetime, timezone

from .. import VERSION
from . import j1939

OBD_REQ = {0x7DF} | set(range(0x7E0, 0x7E8))
OBD_RESP = set(range(0x7E8, 0x7F0))
UDS_SERVICES = {0x10: "DiagnosticSessionControl", 0x11: "ECUReset", 0x14: "ClearDTC", 0x22: "ReadDataByIdentifier",
                0x27: "SecurityAccess", 0x2E: "WriteDataByIdentifier", 0x31: "RoutineControl", 0x34: "RequestDownload", 0x3E: "TesterPresent"}
UDS_WRITE = {0x11, 0x14, 0x2E, 0x31, 0x34}


def _is_diag_ext(can_id: int) -> bool:
    # ISO 15765-4 29-bit diagnostics: 18DB33F1 functional, 18DAxxF1 / 18DAF1xx physical.
    return (can_id >> 16) in (0x18DA, 0x18DB)


def _iso_tp_service(data: bytes):
    """First UDS/OBD service byte of a single or first ISO-TP frame."""
    if not data:
        return None
    pci = data[0] >> 4
    if pci == 0 and len(data) > 1:
        return data[1]
    if pci == 1 and len(data) > 2:
        return data[2]
    return None


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="seconds")


def analyze(frames: list, bitrate: int, listen_only, source: str, iface: str = "", platform: str = "") -> dict:
    if not frames:
        raise ValueError("The capture holds no CAN frames. Check the wiring, the bitrate and that the vehicle is awake.")
    frames = sorted(frames, key=lambda f: f.ts)
    duration = max(frames[-1].ts - frames[0].ts, 0.001)
    by_id = defaultdict(list)
    bits = 0
    for f in frames:
        by_id[(f.id, f.ext)].append(f)
        bits += (67 if f.ext else 47) + 8 * f.dlc
    bus_load = min(100.0, bits * 1.2 / (bitrate * duration) * 100)  # 1.2 ≈ worst-case bit stuffing

    ext_share = sum(1 for f in frames if f.ext) / len(frames)
    protocol = "j1939" if ext_share > 0.6 else "iso11898-11bit" if ext_share < 0.4 else "mixed"

    # Per-identifier statistics and timing anomalies (a second sender on a periodic ID shows as short gaps).
    top, anomalies = [], []
    for (cid, ext), fs in by_id.items():
        gaps = [b.ts - a.ts for a, b in zip(fs, fs[1:]) if b.ts > a.ts]
        period = statistics.median(gaps) if len(gaps) >= 5 else None
        row = {"id": f"0x{cid:08X}" if ext else f"0x{cid:03X}", "ext": ext, "count": len(fs), "dlc": fs[-1].dlc,
               "periodMs": round(period * 1000, 1) if period else None}
        if ext and protocol != "iso11898-11bit":
            p = j1939.parse_id(cid)
            row.update({"pgn": p["pgn"], "pgnName": j1939.pgn_name(p["pgn"]), "sa": p["sa"]})
        top.append(row)
        if period and len(gaps) >= 20:
            short = sum(1 for g in gaps if g < 0.5 * period)
            if short / len(gaps) > 0.05:
                anomalies.append({"id": row["id"], "note": f"{short} of {len(gaps)} gaps under half the {row['periodMs']} ms period: possible second sender"})
    top.sort(key=lambda r: -r["count"])

    # J1939 content.
    tp = j1939.Transport()
    claims, conflicts, requests_from = {}, set(), set()
    dm13, dm1_dtcs, vin, comp = False, 0, "", ""
    sas, powertrain = set(), set()
    diag = {"obdRequests": 0, "udsRequests": 0, "udsWriteServices": [], "sources": []}
    diag_sources = set()

    for f in frames:
        if f.ext and protocol != "iso11898-11bit" and not _is_diag_ext(f.id):
            p = j1939.parse_id(f.id)
            sas.add(p["sa"])
            pgn = p["pgn"]
            if pgn in j1939.POWERTRAIN_PGNS:
                powertrain.add(j1939.pgn_name(pgn))
            if pgn == 0xEE00 and len(f.data) == 8:
                name = f.data.hex()
                if p["sa"] in claims and claims[p["sa"]] != name:
                    conflicts.add(p["sa"])
                claims.setdefault(p["sa"], name)
            elif pgn == 0xDF00:
                dm13 = True
            elif pgn == 0xEA00:
                requests_from.add(p["sa"])
                if p["sa"] in j1939.DIAG_TOOL_SA:
                    diag_sources.add(f"J1939 tool SA {p['sa']}")
            elif pgn == 0xFECA and len(f.data) <= 8:
                dm1_dtcs = max(dm1_dtcs, j1939.dm1_active_count(f.data))
            elif pgn == 0xFEEC and len(f.data) <= 8 and b"*" in f.data:
                vin = vin or j1939.decode_vin(f.data)
            done = tp.feed(p["sa"], p["da"], pgn, f.data)
            if done:
                tpgn, _, payload = done
                if tpgn == 0xFEEC:
                    vin = vin or j1939.decode_vin(payload)
                elif tpgn == 0xFEEB:
                    comp = comp or j1939.decode_component_id(payload)
                elif tpgn == 0xFECA:
                    dm1_dtcs = max(dm1_dtcs, j1939.dm1_active_count(payload))
        # Diagnostics (11-bit OBD/UDS, or 29-bit ISO 15765-4).
        # 11-bit: 7DF functional, 7E0-7E7 physical. 29-bit: 18DB33F1 / 18DAxxF1, where source F1 is the tester.
        is_req = (not f.ext and f.id in OBD_REQ) or (f.ext and _is_diag_ext(f.id) and (f.id & 0xFF) == 0xF1)
        if is_req:
            svc = _iso_tp_service(f.data)
            if svc is not None and svc < 0x10:
                diag["obdRequests"] += 1
            elif svc is not None:
                diag["udsRequests"] += 1
                if svc in UDS_WRITE and UDS_SERVICES[svc] not in diag["udsWriteServices"]:
                    diag["udsWriteServices"].append(UDS_SERVICES[svc])
            diag_sources.add(f"0x{f.id:08X}" if f.ext else f"0x{f.id:03X}")

    diag["sources"] = sorted(diag_sources)
    non_diag = [r for r in top if not ((not r["ext"] and int(r["id"], 16) in OBD_REQ | OBD_RESP) or (r["ext"] and _is_diag_ext(int(r["id"], 16))))]
    return {
        "agent": {"version": VERSION, "platform": platform[:80]},
        "simulated": False,
        "startedAt": _iso(frames[0].ts), "finishedAt": _iso(frames[-1].ts),
        "source": source, "interface": iface, "bitrate": bitrate, "listenOnly": listen_only,
        "durationS": round(duration, 1), "frames": len(frames), "protocol": protocol,
        "idsStd": sum(1 for k in by_id if not k[1]), "idsExt": sum(1 for k in by_id if k[1]),
        "ecuCount": len(sas - j1939.DIAG_TOOL_SA) if protocol != "iso11898-11bit" else len(non_diag),
        "nonDiagIds": len(non_diag), "busLoadPct": round(bus_load, 1),
        "powertrainVisible": sorted(powertrain),
        "topIds": top[:60],
        "j1939": {"addressClaims": [{"sa": sa, "name": n} for sa, n in sorted(claims.items())][:60],
                  "conflicts": sorted(conflicts), "dm13Seen": dm13, "dm1ActiveDtcs": dm1_dtcs,
                  "vin": vin, "componentId": comp, "requestsFrom": sorted(requests_from)},
        "diag": diag,
        "timingAnomalies": anomalies[:20],
        "active": None,
        "errors": [],
    }
