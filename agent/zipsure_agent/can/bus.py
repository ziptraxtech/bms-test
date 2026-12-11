"""CAN access. SocketCAN (Linux: Raspberry Pi CAN HAT, USB-CAN adapters) and an in-memory bus for tests.

Listen-only is set on the interface itself, by the controller, so the adapter never ACKs or transmits:
    sudo ip link set can0 down
    sudo ip link set can0 type can bitrate 500000 listen-only on
    sudo ip link set can0 up
"""
import socket
import struct
import subprocess
import time

from .frames import Frame

CAN_EFF_FLAG, CAN_RTR_FLAG, CAN_EFF_MASK = 0x80000000, 0x40000000, 0x1FFFFFFF
_FMT = "=IB3x8s"


def listen_only_state(iface: str):
    """True / False from `ip -details link show`, or None when it can't be read."""
    try:
        out = subprocess.run(["ip", "-details", "link", "show", iface], capture_output=True, text=True, timeout=5).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    if not out:
        return None
    return "LISTEN-ONLY" in out.upper()


class SocketCANBus:
    def __init__(self, iface: str):
        if not hasattr(socket, "AF_CAN"):
            raise RuntimeError("SocketCAN needs Linux. On other systems, capture with Zeflash or a logger and import the candump file.")
        self.iface = iface
        self.sock = socket.socket(socket.AF_CAN, socket.SOCK_RAW, socket.CAN_RAW)
        self.sock.bind((iface,))
        self.sock.settimeout(0.5)

    def recv(self, timeout: float = 0.5):
        self.sock.settimeout(timeout)
        try:
            raw = self.sock.recv(16)
        except socket.timeout:
            return None
        can_id, dlc, data = struct.unpack(_FMT, raw)
        ext = bool(can_id & CAN_EFF_FLAG)
        return Frame(time.time(), can_id & CAN_EFF_MASK, ext, data[:dlc], bool(can_id & CAN_RTR_FLAG), self.iface)

    def send(self, can_id: int, ext: bool, data: bytes):
        self.sock.send(struct.pack(_FMT, can_id | (CAN_EFF_FLAG if ext else 0), len(data), data.ljust(8, b"\x00")))

    def close(self):
        self.sock.close()


class MemoryBus:
    """Test double: plays back frames and lets a simulated ECU answer what is sent."""

    def __init__(self, frames=None, responder=None):
        self.queue = list(frames or [])
        self.sent = []
        self.responder = responder

    def recv(self, timeout: float = 0.5):
        return self.queue.pop(0) if self.queue else None

    def send(self, can_id: int, ext: bool, data: bytes):
        self.sent.append((can_id, ext, bytes(data)))
        if self.responder:
            self.queue.extend(self.responder(can_id, ext, bytes(data)))

    def close(self):
        pass


def capture(bus, seconds: float, max_frames: int = 500_000, log=print) -> list:
    frames, end = [], time.time() + seconds
    while time.time() < end and len(frames) < max_frames:
        f = bus.recv(0.5)
        if f is not None:
            frames.append(f)
        elif isinstance(bus, MemoryBus) and not bus.queue:
            break
    log(f"Captured {len(frames)} frames")
    return frames
