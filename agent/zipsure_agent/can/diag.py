"""On-site, read-only diagnostic requests. Only with a tester present, vehicle parked, ignition on, interface
switched out of listen-only for this step. Every transmitted frame must match WHITELIST exactly:

  ISO 15765-4 / SAE J1979 (OBD-II on CAN)   Mode 01 PID 00 (supported PIDs), Mode 09 PID 02 (VIN)
  ISO 14229 (UDS), default session          ReadDataByIdentifier F190 (VIN)
  ISO 15765-2 (ISO-TP)                      Flow control "continue to send", needed to receive multi-frame answers
  SAE J1939-21 Request (PGN 59904)          for PGN 65260 (VIN) and 65259 (component ID), from tool address 249

No writes, no session changes, no security access, no resets, no routines, no clearing of codes.
"""
import time

from . import j1939

TESTER_SA = 0xF9
FC = b"\x30\x00\x00"
WHITELIST = {
    (0x7DF, False, b"\x02\x01\x00"), (0x7DF, False, b"\x02\x09\x02"),
    (0x18DB33F1, True, b"\x02\x01\x00"), (0x18DB33F1, True, b"\x02\x09\x02"),
    (0x18EAFFF9, True, b"\xec\xfe\x00"), (0x18EAFFF9, True, b"\xeb\xfe\x00"),
}
WHITELIST |= {(0x7E0 + i, False, b"\x03\x22\xf1\x90") for i in range(8)}
WHITELIST |= {(0x7E0 + i, False, FC) for i in range(8)}
WHITELIST |= {(0x18DA00F1 | (t << 8), True, FC) for t in range(256)}


class NotWhitelisted(RuntimeError):
    pass


def tx(bus, can_id: int, ext: bool, payload: bytes, sent: list):
    if (can_id, ext, payload) not in WHITELIST:
        raise NotWhitelisted(f"refusing to transmit {can_id:X}#{payload.hex()}: not a whitelisted read-only request")
    bus.send(can_id, ext, payload.ljust(8, b"\x00"))
    sent.append(f"{can_id:X}#{payload.hex().upper()}")
    time.sleep(0.02)


def _resp_to_req(resp_id: int, ext: bool) -> int:
    if not ext:
        return resp_id - 8  # 7E8 → 7E0
    return 0x18DA00F1 | ((resp_id & 0xFF) << 8)  # 18DAF1xx → 18DAxxF1


def isotp_request(bus, req_id: int, ext: bool, payload: bytes, sent: list, timeout: float = 1.0) -> dict:
    """Sends one single-frame request, returns {responder_id: response_bytes}."""
    tx(bus, req_id, ext, bytes([len(payload)]) + payload, sent)
    out, partial, end = {}, {}, time.time() + timeout
    while time.time() < end:
        f = bus.recv(0.2)
        if f is None:
            if not getattr(bus, "queue", True):
                break
            continue
        is_resp = (not f.ext and 0x7E8 <= f.id <= 0x7EF) or (f.ext and (f.id >> 8) == 0x18DAF1)
        if not is_resp or f.ext != ext or not f.data:
            continue
        pci = f.data[0] >> 4
        if pci == 0:
            out[f.id] = f.data[1: 1 + (f.data[0] & 0xF)]
        elif pci == 1:
            total = ((f.data[0] & 0xF) << 8) | f.data[1]
            partial[f.id] = {"total": total, "buf": bytearray(f.data[2:8])}
            tx(bus, _resp_to_req(f.id, ext), ext, FC, sent)
        elif pci == 2 and f.id in partial:
            p = partial[f.id]
            p["buf"] += f.data[1:8]
            if len(p["buf"]) >= p["total"]:
                out[f.id] = bytes(p["buf"][: p["total"]])
                del partial[f.id]
    return out


def j1939_request(bus, pgn_bytes: bytes, want: int, sent: list, timeout: float = 2.0):
    tx(bus, 0x18EAFFF9, True, pgn_bytes, sent)
    tp, end = j1939.Transport(), time.time() + timeout
    while time.time() < end:
        f = bus.recv(0.2)
        if f is None:
            if not getattr(bus, "queue", True):
                break
            continue
        if not f.ext:
            continue
        p = j1939.parse_id(f.id)
        if p["pgn"] == want and len(f.data) <= 8:
            return f.data
        done = tp.feed(p["sa"], p["da"], p["pgn"], f.data)
        if done and done[0] == want:
            return done[2]
    return None


def _ascii(b: bytes) -> str:
    return b.decode("ascii", "replace").strip("\x00 ").strip()


def run_active(bus, protocol: str, log=print) -> dict:
    sent, res = [], {"performed": True, "obdResponders": [], "obdPidsSupported": {}, "obdVin": "", "udsVin": {},
                     "j1939Vin": "", "j1939ComponentId": "", "framesSent": [], "notes": []}
    if protocol in ("iso11898-11bit", "mixed"):
        for ext, fid in ((False, 0x7DF), (True, 0x18DB33F1)):
            pids = isotp_request(bus, fid, ext, b"\x01\x00", sent)
            for rid, data in pids.items():
                if data[:2] == b"\x41\x00":
                    name = f"0x{rid:08X}" if ext else f"0x{rid:03X}"
                    res["obdResponders"].append(name)
                    res["obdPidsSupported"][name] = data[2:6].hex().upper()
            if pids:
                vins = isotp_request(bus, fid, ext, b"\x09\x02", sent)
                for data in vins.values():
                    if data[:2] == b"\x49\x02":
                        res["obdVin"] = _ascii(data[3:])
                if not ext:
                    for rid in pids:
                        uds = isotp_request(bus, _resp_to_req(rid, False), False, b"\x22\xf1\x90", sent)
                        for r, data in uds.items():
                            if data[:3] == b"\x62\xf1\x90":
                                res["udsVin"][f"0x{r:03X}"] = _ascii(data[3:])
                            elif data[:1] == b"\x7f":
                                res["notes"].append(f"0x{r:03X} refused F190 (NRC 0x{data[2]:02X})" if len(data) > 2 else f"0x{r:03X} refused F190")
                break
    if protocol in ("j1939", "mixed"):
        vin = j1939_request(bus, b"\xec\xfe\x00", 0xFEEC, sent)
        if vin:
            res["j1939Vin"] = j1939.decode_vin(vin)
        comp = j1939_request(bus, b"\xeb\xfe\x00", 0xFEEB, sent)
        if comp:
            res["j1939ComponentId"] = j1939.decode_component_id(comp)
    res["framesSent"] = sent
    log(f"Diagnostic reads done: {len(sent)} whitelisted frames sent")
    return res
