"""SAE J1939 helpers: identifier fields, PGN names, transport protocol (BAM and RTS/CTS) reassembly."""

PGN_NAMES = {
    0xEA00: "Request",
    0xEC00: "TP connection management",
    0xEB00: "TP data transfer",
    0xEE00: "Address claimed",
    0xDF00: "DM13 stop/start broadcast",
    0xEF00: "Proprietary A",
    0xF004: "EEC1 engine/motor speed",
    0xFEF1: "CCVS vehicle speed",
    0xFECA: "DM1 active diagnostic codes",
    0xFECB: "DM2 previously active codes",
    0xFEEB: "Component identification",
    0xFEEC: "Vehicle identification (VIN)",
    0xFEE5: "Engine hours",
    0xFEF7: "Vehicle electrical power",
}
# Source addresses 249/250 are reserved for off-board diagnostic tools.
DIAG_TOOL_SA = {0xF9, 0xFA}
POWERTRAIN_PGNS = {0xF004, 0xFEF1}


def parse_id(can_id: int) -> dict:
    priority = (can_id >> 26) & 0x7
    edp, dp = (can_id >> 25) & 1, (can_id >> 24) & 1
    pf, ps, sa = (can_id >> 16) & 0xFF, (can_id >> 8) & 0xFF, can_id & 0xFF
    pdu1 = pf < 240
    pgn = (edp << 17) | (dp << 16) | (pf << 8) | (0 if pdu1 else ps)
    return {"priority": priority, "pgn": pgn, "sa": sa, "da": ps if pdu1 else 0xFF}


def pgn_name(pgn: int) -> str:
    if pgn in PGN_NAMES:
        return PGN_NAMES[pgn]
    if 0xFF00 <= pgn <= 0xFFFF:
        return "Proprietary B"
    return ""


class Transport:
    """Reassembles multi-packet J1939 messages (TP.CM BAM / RTS + TP.DT), passively."""

    def __init__(self):
        self.sessions = {}

    def feed(self, sa: int, da: int, pgn: int, data: bytes):
        """Returns (pgn, sa, payload) when a multi-packet message completes, else None."""
        if pgn == 0xEC00 and len(data) == 8 and data[0] in (16, 32):  # RTS or BAM
            size = data[1] | (data[2] << 8)
            target = data[5] | (data[6] << 8) | (data[7] << 16)
            key = (sa, 0xFF if data[0] == 32 else da)
            self.sessions[key] = {"pgn": target, "size": size, "packets": data[3], "parts": {}}
            return None
        if pgn == 0xEB00 and len(data) == 8:
            key = (sa, da)
            s = self.sessions.get(key)
            if not s:
                return None
            s["parts"][data[0]] = data[1:8]
            if len(s["parts"]) >= s["packets"]:
                payload = b"".join(s["parts"].get(i, b"\xff" * 7) for i in range(1, s["packets"] + 1))[: s["size"]]
                del self.sessions[key]
                return s["pgn"], sa, payload
        return None


def decode_vin(payload: bytes) -> str:
    return payload.split(b"*")[0].decode("ascii", "replace").strip()


def decode_component_id(payload: bytes) -> str:
    fields = [f.decode("ascii", "replace").strip() for f in payload.split(b"*")]
    return " / ".join(f for f in fields if f)[:120]


def dm1_active_count(payload: bytes) -> int:
    """Counts active DTCs in a DM1 message (4 bytes each after 2 lamp bytes); SPN 0 / FMI 0 means none."""
    count = 0
    for i in range(2, len(payload) - 3, 4):
        spn = payload[i] | (payload[i + 1] << 8) | ((payload[i + 2] >> 5) << 16)
        if spn and spn != 0x7FFFF:  # 0 = no fault, all ones = not available
            count += 1
    return count
