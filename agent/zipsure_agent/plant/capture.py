"""Live listen-only capture on Linux (AF_PACKET). There is no send path in this module: the socket is only read.
The interface's own transmit counter is read before and after, so anything the operating system sent (DHCP, IPv6
router solicitations) is reported. Give the mirror-port interface no IP address: `sudo ip link set eth1 up` only."""
import socket
import sys
import time

from .pcap import LINKTYPE_ETHERNET, Packet

ETH_P_ALL = 0x0003


def _tx(iface: str):
    try:
        with open(f"/sys/class/net/{iface}/statistics/tx_packets") as f:
            return int(f.read().strip())
    except (OSError, ValueError):
        return None


def capture(iface: str, seconds: float, log=print):
    """Returns (packets, packets the interface transmitted meanwhile or None if unknown)."""
    if not sys.platform.startswith("linux") or not hasattr(socket, "AF_PACKET"):
        raise RuntimeError("Live plant capture needs Linux. Elsewhere, take a capture with Wireshark and run with --capture FILE.")
    try:
        s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.ntohs(ETH_P_ALL))
    except PermissionError:
        raise RuntimeError("Live capture needs root: run the agent with sudo.")
    tx0 = _tx(iface)
    s.bind((iface, 0))
    s.settimeout(1.0)
    out, end, last = [], time.time() + seconds, 0.0
    try:
        while time.time() < end:
            try:
                data = s.recv(65535)
            except socket.timeout:
                continue
            out.append(Packet(time.time(), data, LINKTYPE_ETHERNET))
            if time.time() - last > 30:
                last = time.time()
                log(f"  {len(out)} packets, {int(end - time.time())} s left")
    finally:
        s.close()
    tx1 = _tx(iface)
    return out, (tx1 - tx0 if tx0 is not None and tx1 is not None else None)
