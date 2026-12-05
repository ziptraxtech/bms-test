"""Scan scope guard. Mirrors src/lib/products/scope.ts on the server, and is checked again here
so a tampered or mistaken job can never point the agent at the internet."""
import ipaddress

MAX_HOSTS = 256
MIN_PREFIX = 24


class ScopeError(ValueError):
    pass


# Same ranges as the server: RFC 1918 private networks and link-local.
ALLOWED = [ipaddress.ip_network(n) for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16")]
LOOPBACK = ipaddress.ip_network("127.0.0.0/8")


def _allowed(ip: ipaddress.IPv4Address, lab: bool) -> bool:
    if lab and ip in LOOPBACK:
        return True
    return any(ip in n for n in ALLOWED)


def expand(scope: str, lab: bool = False) -> list:
    """Turns "192.168.1.0/24, 192.168.2.10" into a sorted list of host addresses."""
    hosts = set()
    parts = [p.strip() for p in scope.split(",") if p.strip()]
    if not parts:
        raise ScopeError("empty scope")
    for p in parts:
        try:
            net = ipaddress.ip_network(p, strict=False)
        except ValueError:
            raise ScopeError(f"{p!r} is not an IPv4 address or range")
        if net.version != 4:
            raise ScopeError(f"{p!r}: only IPv4 is supported")
        if net.prefixlen < MIN_PREFIX:
            raise ScopeError(f"{p!r}: ranges larger than /{MIN_PREFIX} are refused")
        if not _allowed(net.network_address, lab) or not _allowed(net.broadcast_address, lab):
            raise ScopeError(f"{p!r} is not a private site address; refusing to scan it")
        addrs = [net.network_address] if net.prefixlen == 32 else list(net.hosts())
        hosts.update(str(a) for a in addrs)
    if len(hosts) > MAX_HOSTS:
        raise ScopeError(f"scope has {len(hosts)} hosts; the limit is {MAX_HOSTS}")
    return sorted(hosts, key=lambda s: tuple(int(x) for x in s.split(".")))


def check_targets(targets: list, hosts: list) -> list:
    bad = [t for t in targets if t not in hosts]
    if bad:
        raise ScopeError(f"targets outside the scope: {', '.join(bad)}")
    return targets
