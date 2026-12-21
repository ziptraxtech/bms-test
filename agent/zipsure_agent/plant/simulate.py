"""Synthetic plant captures for training, demos and tests. Clearly simulated (marked in the file), no real plant."""
import struct

from .pcap import Packet

MAC_A, MAC_B = bytes.fromhex("02005a530001"), bytes.fromhex("02005a530002")


def _ip(a: str) -> bytes:
    return bytes(int(x) for x in a.split("."))


def tcp(ts, src, dst, sport, dport, payload=b"", proto=6) -> Packet:
    l4 = (struct.pack("!HHIIBBHHH", sport, dport, 1, 0, 5 << 4, 0x18, 65535, 0, 0) if proto == 6
          else struct.pack("!HHHH", sport, dport, 8 + len(payload), 0)) + payload
    ip = struct.pack("!BBHHHBBH4s4s", 0x45, 0, 20 + len(l4), 0, 0, 64, proto, 0, _ip(src), _ip(dst))
    return Packet(ts, MAC_B + MAC_A + b"\x08\x00" + ip + l4)


def modbus(fc: int, body: bytes = b"\x00\x00\x00\x01") -> bytes:
    pdu = bytes([fc]) + body
    return struct.pack("!HHHB", 1, 0, len(pdu) + 1, 1) + pdu


def dnp3(fc: int) -> bytes:
    return b"\x05\x64\x0b\xc4\x01\x00\x0a\x00\x00\x00" + bytes([0xC0, 0xC0, fc]) + b"\x0c\x01\x28\x01\x00"


def iec104(type_id: int) -> bytes:
    asdu = bytes([type_id, 1, 6, 0, 1, 0, 0x01, 0x40, 0x00]) + b"\x00\x00\x00\x00\x00"
    return bytes([0x68, 4 + len(asdu), 0x02, 0x00, 0x02, 0x00]) + asdu


TLS = b"\x17\x03\x03\x00\x20" + bytes(32)


def plant(secure: bool = False, seconds: int = 600):
    """An EMS polling a PCS over Modbus and an RTU over IEC 104. The insecure plant adds a rogue laptop writing
    registers, cleartext admin, remote desktop and an internet connection."""
    scada, pcs, rtu, dnp = "10.10.0.5", "10.10.0.20", "10.10.0.30", "10.10.0.60"
    out, t = [], 1_764_000_000.0
    for k in range(0, seconds, 2):
        ts = t + k
        if secure:
            out += [tcp(ts, scada, pcs, 41000, 802, TLS), tcp(ts + 0.01, pcs, scada, 802, 41000, TLS),
                    tcp(ts + 0.5, scada, rtu, 42000, 19998, TLS), tcp(ts + 0.51, rtu, scada, 19998, 42000, TLS)]
        else:
            out += [tcp(ts, scada, pcs, 41000, 502, modbus(3)), tcp(ts + 0.01, pcs, scada, 502, 41000, modbus(3, b"\x02\x00\x64")),
                    tcp(ts + 0.5, scada, rtu, 42000, 2404, iec104(100)), tcp(ts + 0.51, rtu, scada, 2404, 42000, iec104(13))]
    if not secure:
        out += [tcp(t + 60 + k, scada, rtu, 42000, 2404, iec104(50)) for k in range(2)]
        out += [tcp(t + 90, scada, dnp, 43000, 20000, dnp3(5))]
        out += [tcp(t + 120 + k, "10.10.0.77", pcs, 50123, 502, modbus(6, b"\x00\x10\x00\x00")) for k in range(3)]
        out += [tcp(t + 200, scada, rtu, 42000, 2404, iec104(105))]
        out += [tcp(t + 300 + k, "10.10.0.41", pcs, 51000, 23, b"admin\r\n") for k in range(4)]
        out += [tcp(t + 310 + k, "10.10.0.41", "52.66.10.20", 51500, 443, TLS) for k in range(5)]
        out += [tcp(t + 320 + k, "10.10.0.41", "10.10.0.50", 52000, 7070, b"\x00" * 16) for k in range(5)]
    return sorted(out, key=lambda p: p.ts)
