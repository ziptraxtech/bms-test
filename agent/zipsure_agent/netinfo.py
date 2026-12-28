"""What this laptop already knows about its local network, so the web app can fill in the test form.

Nothing is sent on the network: the local address comes from the routing table (a UDP "connect" sends no packet),
the netmask and router from the operating system, and the device list from the ARP cache, i.e. machines this
laptop has already talked to. Only private IPv4 addresses are reported, and never MAC addresses.
"""
import ipaddress
import platform
import re
import socket
import subprocess

MAX_NEIGHBOURS = 64
MIN_PREFIX = 24  # the app and agent refuse ranges larger than a /24


def _run(cmd: list) -> str:
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=5).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


def _private(ip: str) -> bool:
    try:
        a = ipaddress.IPv4Address(ip)
    except ValueError:
        return False
    return a.is_private and not (a.is_loopback or a.is_link_local or a.is_multicast or a.is_unspecified)


def local_ip(server_host: str = "192.0.2.1") -> str:
    """The address the OS would use to reach the server. UDP connect only picks a route; no packet is sent."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect((server_host, 443))
            return s.getsockname()[0]
    except OSError:
        return ""


def _prefix(ip: str, system: str) -> int:
    """Prefix length of the interface holding `ip`; 24 when the OS doesn't say."""
    if system == "Darwin":
        m = re.search(rf"inet {re.escape(ip)} netmask 0x([0-9a-f]{{8}})", _run(["ifconfig"]))
        if m:
            return bin(int(m.group(1), 16)).count("1")
    elif system == "Linux":
        m = re.search(rf"inet {re.escape(ip)}/(\d+)", _run(["ip", "-o", "-4", "addr", "show"]))
        if m:
            return int(m.group(1))
    elif system == "Windows":
        out = _run(["ipconfig"])
        i = out.find(ip)
        m = re.search(r"Subnet Mask[ .]*: ([\d.]+)", out[i:]) if i >= 0 else None
        if m:
            try:
                return ipaddress.IPv4Network(f"0.0.0.0/{m.group(1)}").prefixlen
            except ValueError:
                pass
    return 24


def _gateway(system: str) -> str:
    if system == "Darwin":
        m = re.search(r"gateway: ([\d.]+)", _run(["route", "-n", "get", "default"]))
    elif system == "Linux":
        m = re.search(r"default via ([\d.]+)", _run(["ip", "route", "show", "default"]))
    elif system == "Windows":
        m = re.search(r"Default Gateway[ .]*: ([\d.]+)", _run(["ipconfig"]))
    else:
        m = None
    return m.group(1) if m else ""


def parse_arp(out: str) -> list:
    """IPv4 addresses with a resolved hardware address in `arp -a` / `arp -an` / `ip neigh` output."""
    ips = []
    for line in out.splitlines():
        if re.search(r"incomplete|FAILED|INCOMPLETE|ff[:-]ff[:-]ff[:-]ff[:-]ff[:-]ff", line, re.I):
            continue
        m = re.search(r"\(?(\d+\.\d+\.\d+\.\d+)\)?", line)
        if m and re.search(r"([0-9a-f]{1,2}[:-]){5}[0-9a-f]{1,2}", line, re.I):
            ips.append(m.group(1))
    return ips


def describe(server_host: str = "192.0.2.1") -> dict:
    """{"ip", "cidr", "gateway", "neighbours"} for a private network, or {} when not on one."""
    system = platform.system()
    ip = local_ip(server_host)
    if not _private(ip):
        return {}
    net = ipaddress.IPv4Network(f"{ip}/{max(_prefix(ip, system), MIN_PREFIX)}", strict=False)
    gw = _gateway(system)
    arp = _run(["ip", "neigh"]) if system == "Linux" else _run(["arp", "-an" if system != "Windows" else "-a"])
    seen = []
    for a in ([gw] if gw else []) + parse_arp(arp):
        if a != ip and a not in seen and _private(a) and ipaddress.IPv4Address(a) in net \
                and a not in (str(net.network_address), str(net.broadcast_address)):
            seen.append(a)
    return {"ip": ip, "cidr": str(net), "gateway": gw if gw in seen else "", "neighbours": seen[:MAX_NEIGHBOURS]}
