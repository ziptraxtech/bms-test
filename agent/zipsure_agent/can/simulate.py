"""Synthetic vehicle buses for training, demos and tests. Clearly simulated data, no real vehicle."""
import random
import struct

from .frames import Frame

VIN_BUS = "MA1ZB24E1RS000123"
VIN_CAR = "MA3ZBCAR7RS004567"


def j1939_id(priority: int, pgn: int, sa: int, da: int = 0xFF) -> int:
    pf = (pgn >> 8) & 0xFF
    ps = da if pf < 240 else pgn & 0xFF
    return (priority << 26) | (((pgn >> 16) & 3) << 24) | (pf << 16) | (ps << 8) | sa


def _bam(t: float, sa: int, pgn: int, payload: bytes) -> list:
    packets = (len(payload) + 6) // 7
    cm = bytes([32, len(payload) & 0xFF, len(payload) >> 8, packets, 0xFF, pgn & 0xFF, (pgn >> 8) & 0xFF, pgn >> 16])
    out = [Frame(t, j1939_id(7, 0xEC00, sa), True, cm)]
    for i in range(packets):
        chunk = payload[i * 7:(i + 1) * 7].ljust(7, b"\xff")
        out.append(Frame(t + 0.05 * (i + 1), j1939_id(7, 0xEB00, sa), True, bytes([i + 1]) + chunk))
    return out


def ebus(seconds: float = 30, insecure: bool = True, seed: int = 7) -> list:
    """J1939 e-bus at 250 kbit/s: motor controller (SA 0), VCU (SA 3), BMS gateway (SA 0xF3), instrument cluster (SA 0x17).
    insecure=True adds: a second node claiming SA 3, a spoofed EEC1 sender, DM13 and a diagnostic tool's requests."""
    rnd, t0, frames = random.Random(seed), 1764600000.0, []
    names = {0x00: "0000A00012345601", 0x03: "0000C00022334402", 0xF3: "0000E000AABBCC03", 0x17: "0000600011223304"}
    for sa, name in names.items():
        frames.append(Frame(t0 + 0.01 * sa, j1939_id(6, 0xEE00, sa), True, bytes.fromhex(name)))
    t = t0
    while t < t0 + seconds:
        rpm = int(1500 / 0.125) + rnd.randint(-80, 80)
        frames.append(Frame(t, j1939_id(3, 0xF004, 0x00), True, bytes([0xF0, 0x7D, 0x7D]) + struct.pack("<H", rpm) + b"\xff\x00\x7d"))
        if int(t * 100) % 10 == 0:
            frames.append(Frame(t + 0.001, j1939_id(6, 0xFEF1, 0x00), True, b"\xff" + struct.pack("<H", 32 * 256) + b"\xff\xff\xff\xff\xff"))
            frames.append(Frame(t + 0.002, j1939_id(6, 0xFF10, 0xF3), True, bytes([rnd.randint(0, 255) for _ in range(8)])))
        if int(t) != int(t - 0.01):  # once a second
            frames.append(Frame(t + 0.003, j1939_id(6, 0xFECA, 0x03), True, bytes.fromhex("0000000000000000")))
        t += 0.01
    frames += _bam(t0 + 2.0, 0x03, 0xFEEC, VIN_BUS.encode() + b"*")
    frames += _bam(t0 + 3.0, 0x00, 0xFEEB, b"ZB*MC-250*SN00042*1*")
    if insecure:
        frames.append(Frame(t0 + 5.0, j1939_id(6, 0xEE00, 0x03), True, bytes.fromhex("0000C0009988770F")))  # address claim clash
        for k in range(300):  # injected EEC1 frames interleaved with the real ones
            frames.append(Frame(t0 + 6.0 + k * 0.01 + 0.004, j1939_id(3, 0xF004, 0x00), True, bytes([0xF0, 0x7D, 0x7D, 0, 0x60, 0xFF, 0, 0x7D])))
        frames.append(Frame(t0 + 9.0, j1939_id(6, 0xDF00, 0xF9), True, bytes.fromhex("FF0FFFFFFFFFFFFF")))  # DM13 from a tool address
        frames.append(Frame(t0 + 9.5, j1939_id(6, 0xEA00, 0xF9, 0x00), True, bytes.fromhex("CAFE00")))  # tool requests DM1
    return sorted(frames, key=lambda f: f.ts)


def car(seconds: float = 20, gateway: bool = False, seed: int = 3) -> list:
    """11-bit passenger EV at 500 kbit/s seen from the OBD port. gateway=True: only diagnostic IDs reach the port."""
    rnd, t0, frames = random.Random(seed), 1764600000.0, []
    ecus = {0x101: 0.01, 0x1A0: 0.02, 0x2F1: 0.05, 0x3B4: 0.1, 0x410: 0.1, 0x55C: 0.5}  # powertrain, BMS, charger...
    if not gateway:
        for cid, period in ecus.items():
            t = t0 + rnd.random() * period
            while t < t0 + seconds:
                frames.append(Frame(t, cid, False, bytes([rnd.randint(0, 255) for _ in range(8)])))
                t += period
    frames.append(Frame(t0 + 1.0, 0x7DF, False, bytes.fromhex("0201000000000000")))  # a dongle polling PIDs
    frames.append(Frame(t0 + 1.01, 0x7E8, False, bytes.fromhex("064100BE3EB81100")))
    return sorted(frames, key=lambda f: f.ts)


def car_ecu_responder(vin: str = VIN_CAR):
    """Answers the whitelisted OBD/UDS reads like an ECU at 7E8 would, with ISO-TP flow control."""
    state = {}

    def respond(can_id, ext, data):
        out, t = [], 0.0
        if ext:
            return out
        if can_id == 0x7DF and data[:3] == b"\x02\x01\x00":
            return [Frame(t, 0x7E8, False, bytes.fromhex("064100BE3EB81100"))]
        if can_id == 0x7DF and data[:3] == b"\x02\x09\x02":
            body = b"\x49\x02\x01" + vin.encode()
        elif can_id == 0x7E0 and data[:4] == b"\x03\x22\xf1\x90":
            body = b"\x62\xf1\x90" + vin.encode()
        elif can_id == 0x7E0 and data[0] == 0x30 and "pending" in state:
            body, seq, frames = state.pop("pending"), 1, []
            for i in range(6, len(body), 7):
                frames.append(Frame(t, 0x7E8, False, bytes([0x20 | (seq & 0xF)]) + body[i:i + 7].ljust(7, b"\x00")))
                seq += 1
            return frames
        else:
            return out
        state["pending"] = body
        return [Frame(t, 0x7E8, False, bytes([0x10 | (len(body) >> 8), len(body) & 0xFF]) + body[:6])]
    return respond


def bus_ecu_responder(vin: str = VIN_BUS):
    def respond(can_id, ext, data):
        if ext and can_id == 0x18EAFFF9 and data[:3] == b"\xec\xfe\x00":
            return _bam(0.0, 0x03, 0xFEEC, vin.encode() + b"*")
        if ext and can_id == 0x18EAFFF9 and data[:3] == b"\xeb\xfe\x00":
            return _bam(0.0, 0x00, 0xFEEB, b"ZB*MC-250*SN00042*1*")
        return []
    return respond
