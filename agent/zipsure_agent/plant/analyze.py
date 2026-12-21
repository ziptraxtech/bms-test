"""Decodes a plant capture: conversations by protocol, and the write / operate / restart / file commands inside
Modbus TCP, DNP3 and IEC 60870-5-104. Commands are counted from requests sent to the protocol's server port."""
import ipaddress
import struct
from collections import defaultdict

from .pcap import LINKTYPE_ETHERNET, LINKTYPE_RAW, LINKTYPE_SLL

PORTS = {
    502: "Modbus TCP", 802: "Modbus TCP/TLS", 20000: "DNP3", 2404: "IEC 60870-5-104", 19998: "IEC 60870-5-104/TLS",
    102: "IEC 61850 MMS", 3782: "IEC 61850 MMS/TLS", 4840: "OPC UA", 47808: "BACnet",
    23: "Telnet", 21: "FTP", 80: "HTTP", 8080: "HTTP", 161: "SNMP", 3389: "RDP", 5900: "VNC", 5938: "TeamViewer", 7070: "AnyDesk",
    22: "SSH", 443: "HTTPS", 8443: "HTTPS", 53: "DNS", 123: "NTP", 1883: "MQTT", 8883: "MQTT/TLS",
}
TLS_OVER = {502: "Modbus TCP/TLS", 20000: "DNP3/TLS", 2404: "IEC 60870-5-104/TLS", 102: "IEC 61850 MMS/TLS"}

MODBUS = {5: ("write", "FC5 Write Single Coil"), 6: ("write", "FC6 Write Single Register"), 15: ("write", "FC15 Write Multiple Coils"),
          16: ("write", "FC16 Write Multiple Registers"), 22: ("write", "FC22 Mask Write Register"), 23: ("write", "FC23 Read/Write Registers"),
          21: ("file", "FC21 Write File Record")}
DNP3 = {2: ("write", "WRITE"), 3: ("operate", "SELECT"), 4: ("operate", "OPERATE"), 5: ("operate", "DIRECT OPERATE"),
        6: ("operate", "DIRECT OPERATE NR"), 13: ("restart", "COLD RESTART"), 14: ("restart", "WARM RESTART"),
        25: ("file", "OPEN FILE"), 27: ("file", "DELETE FILE")}
IEC104 = {45: "C_SC single command", 46: "C_DC double command", 47: "C_RC step command", 48: "C_SE_NA setpoint", 49: "C_SE_NB setpoint",
          50: "C_SE_NC setpoint", 51: "C_BO bitstring", 58: "C_SC_TA single command", 59: "C_DC_TA double command", 60: "C_RC_TA step command",
          61: "C_SE_TA setpoint", 62: "C_SE_TB setpoint", 63: "C_SE_TC setpoint", 64: "C_BO_TA bitstring"}


def is_public(ip: str) -> bool:
    a = ipaddress.ip_address(ip)
    return a.is_global and not a.is_multicast


def _ip_of(p):
    """Returns (src, dst, proto, sport, dport, payload) for IPv4 TCP/UDP, else None."""
    d = p.data
    if p.linktype == LINKTYPE_ETHERNET:
        if len(d) < 14:
            return None
        et, o = struct.unpack("!H", d[12:14])[0], 14
        while et in (0x8100, 0x88A8) and len(d) >= o + 4:
            et, o = struct.unpack("!H", d[o + 2:o + 4])[0], o + 4
        if et != 0x0800:
            return None
    elif p.linktype == LINKTYPE_SLL:
        if len(d) < 16 or struct.unpack("!H", d[14:16])[0] != 0x0800:
            return None
        o = 16
    elif p.linktype == LINKTYPE_RAW:
        o = 0
    else:
        return None
    if len(d) < o + 20 or d[o] >> 4 != 4:
        return None
    ihl = (d[o] & 0x0F) * 4
    total = struct.unpack("!H", d[o + 2:o + 4])[0]
    proto, src, dst = d[o + 9], ".".join(map(str, d[o + 12:o + 16])), ".".join(map(str, d[o + 16:o + 20]))
    end = min(len(d), o + total) if total else len(d)
    t = o + ihl
    if proto == 6 and len(d) >= t + 20:
        sp, dp = struct.unpack("!HH", d[t:t + 4])
        return src, dst, "tcp", sp, dp, d[t + (d[t + 12] >> 4) * 4:end]
    if proto == 17 and len(d) >= t + 8:
        sp, dp = struct.unpack("!HH", d[t:t + 4])
        return src, dst, "udp", sp, dp, d[t + 8:end]
    return src, dst, str(proto), 0, 0, b""


def _commands(port: int, pl: bytes):
    """Yields (proto, kind, code) for each command in a request payload."""
    if port == 502 and len(pl) >= 8:
        fc = pl[7]
        if fc in MODBUS:
            yield ("Modbus TCP",) + MODBUS[fc]
        elif fc == 8 and len(pl) >= 10 and struct.unpack("!H", pl[8:10])[0] == 1:
            yield ("Modbus TCP", "restart", "FC8 Restart Communications")
    elif port == 20000 and len(pl) >= 13 and pl[:2] == b"\x05\x64":
        fc = pl[12]
        if fc in DNP3:
            yield ("DNP3",) + DNP3[fc]
    elif port == 2404:
        i = 0
        while i + 2 <= len(pl) and pl[i] == 0x68:
            ln = pl[i + 1]
            apdu = pl[i:i + 2 + ln]
            if len(apdu) >= 7 and apdu[2] & 1 == 0:  # I-format carries an ASDU
                tid = apdu[6]
                if tid in IEC104:
                    yield ("IEC 60870-5-104", "operate", IEC104[tid])
                elif tid == 105:
                    yield ("IEC 60870-5-104", "restart", "C_RP reset process")
                elif 120 <= tid <= 127:
                    yield ("IEC 60870-5-104", "file", f"F_ file transfer ({tid})")
            i += 2 + ln


def analyze(packets, source: str, iface: str, plat: str, version: str, sent_packets: int = 0, simulated: bool = False) -> dict:
    flows = defaultdict(lambda: [0, 0])
    cmds = defaultdict(int)
    roles = defaultdict(set)
    hosts = set()
    errors = []
    for p in packets:
        x = _ip_of(p)
        if not x:
            continue
        src, dst, tp, sp, dp, pl = x
        hosts.update((src, dst))
        if dp in PORTS or (sp not in PORTS and dp < sp):
            client, server, port, request = src, dst, dp, True
        else:
            client, server, port, request = dst, src, sp, False
        name = PORTS.get(port, f"{tp.upper()} {port}" if port else f"IP proto {tp}")
        if port in TLS_OVER and len(pl) >= 3 and pl[0] == 0x16 and pl[1] == 0x03:
            name = TLS_OVER[port]
        f = flows[(client, server, name, port)]
        f[0] += 1
        f[1] += len(p.data)
        if port in PORTS:
            roles[server].add(f"{name} server")
            roles[client].add(f"{name} client")
        if request and pl and name in ("Modbus TCP", "DNP3", "IEC 60870-5-104"):
            for proto, kind, code in _commands(port, pl):
                cmds[(proto, client, server, kind, code)] += 1
    ts = [p.ts for p in packets]
    if not packets:
        errors.append("No packets captured")
    elif not flows:
        errors.append("No IPv4 traffic in the capture")
    flow_list = sorted(({"src": c, "dst": s, "proto": n, "dport": port, "packets": v[0], "bytes": v[1]} for (c, s, n, port), v in flows.items()),
                       key=lambda f: -f["packets"])
    if len(flow_list) > 500:
        errors.append(f"{len(flow_list)} conversations; the 500 busiest are reported")
    return {
        "agent": {"version": version, "platform": plat[:80]}, "simulated": simulated,
        "startedAt": "", "finishedAt": "", "source": source, "interface": iface[:32],
        "durationS": round(max(ts) - min(ts), 1) if ts else 0, "packets": len(packets), "sentPackets": sent_packets, "listenOnly": True,
        "hosts": [{"ip": h, "public": is_public(h), "roles": sorted(roles[h])[:10]} for h in sorted(hosts)][:500],
        "flows": flow_list[:500],
        "commands": [{"proto": pr, "src": s, "dst": d, "kind": k, "code": c, "count": n} for (pr, s, d, k, c), n in sorted(cmds.items())][:300],
        "errors": errors,
    }
