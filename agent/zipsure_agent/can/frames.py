"""CAN frames and the candump log format (Linux can-utils), which Zeflash exports also use:

    (1764600000.123456) can0 18FEF100#FFFF34120000FFFF     extended (8 hex digit) ID
    (1764600000.124001) can0 7E8#0641001E3FA01300          standard (3 hex digit) ID
    (1764600000.125000) can0 123#R                         remote frame
"""
import re
from dataclasses import dataclass, field

_LINE = re.compile(r"^\((\d+\.\d+)\)\s+(\S+)\s+([0-9A-Fa-f]{3}|[0-9A-Fa-f]{8})#(R\d?|[0-9A-Fa-f]*)\s*$")


@dataclass
class Frame:
    ts: float
    id: int
    ext: bool
    data: bytes = b""
    rtr: bool = False
    iface: str = "can0"
    dlc: int = field(init=False)

    def __post_init__(self):
        self.dlc = len(self.data)

    def to_candump(self) -> str:
        ident = f"{self.id:08X}" if self.ext else f"{self.id:03X}"
        payload = "R" if self.rtr else self.data.hex().upper()
        return f"({self.ts:.6f}) {self.iface} {ident}#{payload}"


def parse_candump(text: str) -> list:
    frames, bad = [], 0
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        m = _LINE.match(line)
        if not m:
            bad += 1
            continue
        ts, iface, ident, payload = m.groups()
        rtr = payload.upper().startswith("R")
        data = b"" if rtr else bytes.fromhex(payload)
        if len(data) > 8:  # classic CAN only; CAN FD lines use ## and are skipped
            bad += 1
            continue
        frames.append(Frame(float(ts), int(ident, 16), len(ident) == 8, data, rtr, iface))
    if bad and not frames:
        raise ValueError("No candump-format lines found in this file.")
    return frames


def write_candump(frames: list) -> str:
    return "\n".join(f.to_candump() for f in frames) + "\n"
