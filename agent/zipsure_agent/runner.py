"""Turns a job into observations: scope check, host discovery, per-host probes, radio scans."""
import platform
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from . import VERSION, probes, radio
from .scope import check_targets, expand

DISCOVERY_PORTS = [80, 443, 502, 22, 23, 1883, 8080, 21, 8443, 102, 2404, 20000]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def discover(hosts: list, workers: int = 64) -> list:
    """Finds live hosts by trying a few common ports (no ICMP, so no root needed)."""
    pairs = [(h, p) for h in hosts for p in DISCOVERY_PORTS]
    with ThreadPoolExecutor(max_workers=workers) as ex:
        hits = ex.map(lambda hp: hp[0] if probes.tcp_open(hp[0], hp[1], 0.5) else None, pairs)
    live = {h for h in hits if h}
    return [h for h in hosts if h in live]


def run_job(job: dict, lab: bool = False, radios: bool = True, log=print) -> dict:
    scope = job["scope"].get("scope", "")
    # Connected devices on SIM only have no local network: then only the air (Wi-Fi, Bluetooth) is checked.
    hosts = expand(scope, lab=lab) if scope else []
    targets = check_targets(job["scope"].get("targets", []), hosts) if scope else []
    obs = {
        "agent": {"version": VERSION, "platform": f"{platform.system()} {platform.release()}"[:80]},
        "simulated": bool(job.get("simulated", False)),
        "startedAt": _now(), "finishedAt": "", "scope": scope, "targets": targets,
        "wifi": {"supported": False, "networks": []}, "ble": {"supported": False, "devices": []},
        "hosts": [], "errors": [],
    }
    log(f"Scope {scope}: {len(hosts)} address(es); targets {', '.join(targets) or 'none named'}" if scope else "No network scope: radio checks only")
    live = sorted(set(discover(hosts)) | set(targets), key=lambda s: tuple(int(x) for x in s.split("."))) if hosts else []
    log(f"{len(live)} host(s) answered")
    for ip in live[:64]:
        h = probes.probe_host(ip, ip in targets)
        ports = ", ".join(str(p["port"]) for p in h["openPorts"]) or "none"
        log(f"  {ip}{' (target)' if h['isTarget'] else ''}: open {ports}")
        obs["hosts"].append(h)
    if len(live) > 64:
        obs["errors"].append(f"{len(live)} hosts answered; only the first 64 were probed")
    if radios:
        log("Scanning Wi-Fi and Bluetooth (listen only)")
        obs["wifi"] = radio.wifi_scan()
        obs["ble"] = radio.ble_scan()
        if not obs["wifi"]["supported"]:
            obs["errors"].append("Wi-Fi scan not supported on this machine")
    obs["finishedAt"] = _now()
    return obs
