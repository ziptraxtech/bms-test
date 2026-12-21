"""Reads classic pcap and pcapng files, writes classic pcap. Standard library only."""
import struct

LINKTYPE_ETHERNET, LINKTYPE_RAW, LINKTYPE_SLL = 1, 101, 113
# Simulated captures written by plant-demo carry this snaplen, so their reports are marked SIMULATED.
SIM_SNAPLEN = 0x5A5353


class Packet:
    __slots__ = ("ts", "data", "linktype")

    def __init__(self, ts: float, data: bytes, linktype: int = LINKTYPE_ETHERNET):
        self.ts, self.data, self.linktype = ts, data, linktype


def read(buf: bytes):
    """Returns (packets, simulated)."""
    if len(buf) < 24:
        raise ValueError("not a capture file (too short)")
    magic = buf[:4]
    if magic == b"\x0a\x0d\x0d\x0a":
        return _read_pcapng(buf), False
    for endian in ("<", ">"):
        m = struct.unpack(endian + "I", magic)[0]
        if m in (0xA1B2C3D4, 0xA1B23C4D):
            nano = m == 0xA1B23C4D
            snaplen, linktype = struct.unpack(endian + "II", buf[16:24])
            out, o = [], 24
            while o + 16 <= len(buf):
                sec, frac, incl, _ = struct.unpack(endian + "IIII", buf[o:o + 16])
                o += 16
                out.append(Packet(sec + frac / (1e9 if nano else 1e6), buf[o:o + incl], linktype))
                o += incl
            return out, snaplen == SIM_SNAPLEN
    raise ValueError("not a pcap or pcapng file")


def _read_pcapng(buf: bytes):
    out, o, endian, links = [], 0, "<", []
    while o + 12 <= len(buf):
        btype = struct.unpack(endian + "I", buf[o:o + 4])[0]
        if btype == 0x0A0D0D0A:  # section header: settles byte order
            endian = "<" if buf[o + 8:o + 12] == b"\x4d\x3c\x2b\x1a" else ">"
            links = []
        blen = struct.unpack(endian + "I", buf[o + 4:o + 8])[0]
        if blen < 12 or o + blen > len(buf):
            break
        body = buf[o + 8:o + blen - 4]
        if btype == 1:  # interface description
            links.append(struct.unpack(endian + "H", body[:2])[0])
        elif btype == 6 and len(body) >= 20:  # enhanced packet
            iface, hi, lo, cap, _ = struct.unpack(endian + "IIIII", body[:20])
            out.append(Packet(((hi << 32) | lo) / 1e6, body[20:20 + cap], links[iface] if iface < len(links) else LINKTYPE_ETHERNET))
        elif btype == 3 and len(body) >= 4:  # simple packet, no timestamp
            out.append(Packet(out[-1].ts if out else 0.0, body[4:], links[0] if links else LINKTYPE_ETHERNET))
        o += blen
    return out


def write(packets, simulated: bool = False) -> bytes:
    parts = [struct.pack("<IHHiIII", 0xA1B2C3D4, 2, 4, 0, 0, SIM_SNAPLEN if simulated else 65535, LINKTYPE_ETHERNET)]
    for p in packets:
        sec = int(p.ts)
        parts.append(struct.pack("<IIII", sec, int(round((p.ts - sec) * 1e6)), len(p.data), len(p.data)) + p.data)
    return b"".join(parts)
