"""zipsure-agent command line.

  zipsure-agent pair --server https://zipsureai.com/cybersafe --code ABCD2345 [--name "Site kit 1"]
  zipsure-agent run [--once] [--yes]          poll for jobs and run them
  zipsure-agent scan --scope 192.168.1.0/24 --targets 192.168.1.20 --out obs.json   offline scan, no server
  zipsure-agent lab                           start mock site devices on 127.0.0.2 / 127.0.0.3
  zipsure-agent can-capture --iface can0 --bitrate 250000 --seconds 120   listen-only CAN capture
  zipsure-agent can-analyze --file zeflash-export.log --bitrate 250000    analyse a capture offline
  zipsure-agent can-demo --vehicle ebus --out demo.log                    simulated capture for training
  zipsure-agent plant-analyze --file plant.pcap --masters 10.10.0.5        analyse a plant capture offline (listen-only)
  zipsure-agent plant-demo --out demo.pcap [--secure]                     simulated plant capture for training
  zipsure-agent status                        show pairing and last contact
"""
import argparse
import json
import platform
import sys
import time

from urllib.parse import urlparse

from . import VERSION, api, lab as labmod, netinfo
from .can import analyze as can_analyze, bus as can_bus, simulate as can_sim
from .can.frames import parse_candump, write_candump
from .can.runner import run_vehicle_job
from .plant import analyze as plant_analyze, pcap as plant_pcap, simulate as plant_sim
from .plant.runner import run_plant_job
from .runner import run_job
from .scope import ScopeError

POLL_SECONDS = 10
NETWORK_EVERY = 60  # seconds between refreshes of what the laptop knows about its network
_net_cache = {"at": 0.0, "value": {}}


def _network(server: str) -> dict:
    """Local network summary for the web form (see netinfo: nothing is sent on the network). Cached for a minute."""
    if time.time() - _net_cache["at"] > NETWORK_EVERY:
        try:
            _net_cache["value"] = netinfo.describe(urlparse(server).hostname or "192.0.2.1")
        except Exception:  # never let this stop pairing or polling
            _net_cache["value"] = {}
        _net_cache["at"] = time.time()
    return _net_cache["value"]


def _confirm(job: dict, assume_yes: bool) -> bool:
    print("\n=== Zipsure test job ===")
    print(f"  Product : {job['productType']}")
    print(f"  Asset   : {job['assetId']}  at  {job['siteName']}")
    if "plant" in job["scope"]:
        c = job["scope"]["plant"]
        where = "capture file (--capture)" if c.get("source") == "file" else "listen on %s for %s s" % (c.get("iface"), c.get("seconds"))
        print(f"  Capture : {where}")
        print("  Listen-only: nothing is sent onto the plant network. Use a mirror (SPAN) port or a tap.")
    elif "can" in job["scope"]:
        c = job["scope"]["can"]
        print(f"  CAN     : {c.get('source')} {c.get('iface', '')} {c.get('bitrate')} bit/s, {c.get('seconds', '-')} s listen-only")
        print(f"  Diag    : {'on-site read-only requests after a second confirmation' if c.get('active') else 'none (listen only)'}")
    else:
        print(f"  Scope   : {job['scope'].get('scope') or 'none (Wi-Fi and Bluetooth only)'}")
        print(f"  Targets : {', '.join(job['scope'].get('targets', [])) or 'none named'}")
        print("  Probes are read-only: no writes, no password guessing.")
    if assume_yes:
        return True
    try:
        return input("Run this test on this site now? Type 'yes': ").strip().lower() == "yes"
    except EOFError:
        return False


def cmd_pair(a):
    res = api.call(a.server, "/api/agent/pair", body={
        "code": a.code.strip().upper(), "name": a.name or platform.node() or "Zipsure agent",
        "platform": f"{platform.system()} {platform.release()}", "version": VERSION, "network": _network(a.server)})
    api.save_config({"server": a.server.rstrip("/"), "token": res["token"], "agentId": res["agentId"], "name": res["name"]})
    print(f"Paired as \"{res['name']}\". Token saved to {api.CONFIG}")


def _cfg():
    cfg = api.load_config()
    if not cfg.get("token"):
        sys.exit("Not paired yet. In Zipsure, open Field agents, click \"Get the setup command\" and paste it here.\n"
                 "(Or by hand: zipsure-agent pair --server https://... --code XXXXXXXX)")
    return cfg


def cmd_run(a):
    cfg = _cfg()
    print(f"Zipsure agent {VERSION} polling {cfg['server']} (Ctrl+C to stop)")
    net = _network(cfg["server"])
    if net:
        print(f"On network {net['cidr']}: the test form in the app will offer it, plus {len(net['neighbours'])} device(s) this laptop knows.")
    print("Waiting for tests. Queue one in the app: New test, then choose this agent.")
    while True:
        try:
            job = api.call(cfg["server"], "/api/agent/jobs/next", cfg["token"], body={"version": VERSION, "network": _network(cfg["server"])})
        except api.ApiError as e:
            print(f"! {e}")
            if a.once:
                return 1
            time.sleep(POLL_SECONDS * 3)
            continue
        if job and job.get("id"):
            path = f"/api/agent/jobs/{job['id']}/result"
            if not _confirm(job, a.yes):
                api.call(cfg["server"], path, cfg["token"], body={"declined": True})
                print("Declined; the job is cancelled.")
            else:
                try:
                    obs = (run_vehicle_job(job, capture_file=a.capture or "", assume_yes=a.yes) if job["productType"] == "vehicle_can"
                           else run_plant_job(job, capture_file=a.capture or "") if job["productType"] == "grid_plant"
                           else run_job(job, lab=a.lab))
                    res = api.call(cfg["server"], path, cfg["token"], body={"observations": obs}, timeout=60)
                    print(f"Report {res.get('reportId')} issued: {res.get('verdict')} (grade {res.get('grade')})")
                except (ScopeError, ValueError, OSError, RuntimeError) as e:
                    api.call(cfg["server"], path, cfg["token"], body={"error": f"Scope refused by agent: {e}"})
                    print(f"! Scope refused: {e}")
                except api.ApiError as e:
                    print(f"! Upload failed: {e}")
        if a.once:
            return 0
        time.sleep(POLL_SECONDS)


def cmd_scan(a):
    job = {"productType": a.product, "assetId": a.asset or "-", "siteName": "offline",
           "scope": {"scope": a.scope, "targets": [t.strip() for t in a.targets.split(",") if t.strip()]}}
    if not _confirm(job, a.yes):
        return 1
    obs = run_job(job, lab=a.lab, radios=not a.no_radio)
    with open(a.out, "w") as f:
        json.dump(obs, f, indent=2)
    print(f"Saved {a.out}")


def cmd_can_capture(a):
    lo = can_bus.listen_only_state(a.iface)
    if lo is False:
        sys.exit(f"{a.iface} is not listen-only. Run: sudo ip link set {a.iface} type can bitrate {a.bitrate} listen-only on")
    b = can_bus.SocketCANBus(a.iface)
    frames = can_bus.capture(b, a.seconds)
    b.close()
    with open(a.out, "w") as f:
        f.write(write_candump(frames))
    print(f"Saved {len(frames)} frames to {a.out}")


def cmd_can_analyze(a):
    with open(a.file, encoding="utf-8", errors="replace") as f:
        frames = parse_candump(f.read())
    obs = can_analyze.analyze(frames, a.bitrate, True if a.listen_only else None, "file")
    with open(a.out, "w") as f:
        json.dump(obs, f, indent=2)
    print(f"{obs['frames']} frames, {obs['protocol']}, {obs['ecuCount']} ECUs, bus load {obs['busLoadPct']}%. Saved {a.out}")


def cmd_can_demo(a):
    frames = can_sim.ebus(a.seconds, insecure=not a.secure) if a.vehicle == "ebus" else can_sim.car(a.seconds, gateway=a.secure)
    with open(a.out, "w") as f:
        f.write(write_candump(frames))
    print(f"Wrote a SIMULATED {a.vehicle} capture ({len(frames)} frames) to {a.out}")


def cmd_lab(a):
    if not labmod.can_bind():
        sys.exit("Cannot bind 127.0.0.2:23. Run as root/Administrator, or inside a container.")
    servers = labmod.start()
    print(f"Lab devices up: {labmod.OPEN} (open charger), {labmod.HARDENED} (hardened). Ctrl+C to stop.")
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        labmod.stop(servers)


def cmd_plant_analyze(a):
    with open(a.file, "rb") as f:
        packets, simulated = plant_pcap.read(f.read())
    obs = plant_analyze.analyze(packets, "file", a.file.rsplit("/", 1)[-1], f"{platform.system()} {platform.release()}", VERSION, simulated=simulated)
    masters = {m.strip() for m in a.masters.split(",") if m.strip()}
    print(f"{obs['packets']} packets over {obs['durationS']} s, {len(obs['hosts'])} devices, {len(obs['flows'])} conversations")
    for c in obs["commands"]:
        flag = "" if not masters or c["src"] in masters else "   <-- not an authorised master"
        print(f"  {c['proto']:<16} {c['kind']:<8} {c['code']:<28} {c['src']} -> {c['dst']} x{c['count']}{flag}")
    for h in obs["hosts"]:
        if h["public"]:
            print(f"  internet address seen: {h['ip']}")
    with open(a.out, "w") as f:
        json.dump(obs, f, indent=2)
    print(f"Saved {a.out}")


def cmd_plant_demo(a):
    with open(a.out, "wb") as f:
        f.write(plant_pcap.write(plant_sim.plant(secure=a.secure, seconds=a.seconds), simulated=True))
    print(f"Wrote simulated {'secure' if a.secure else 'insecure'} plant capture to {a.out}")


def cmd_status(a):
    cfg = api.load_config()
    print(json.dumps({k: v for k, v in cfg.items() if k != "token"} | {"paired": bool(cfg.get("token"))}, indent=2))


def main(argv=None):
    p = argparse.ArgumentParser(prog="zipsure-agent", description="Zipsure AI on-site test agent")
    p.add_argument("--version", action="version", version=VERSION)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("pair"); s.add_argument("--server", required=True); s.add_argument("--code", required=True); s.add_argument("--name"); s.set_defaults(f=cmd_pair)
    s = sub.add_parser("run"); s.add_argument("--once", action="store_true"); s.add_argument("--yes", action="store_true", help="skip the on-site confirmation prompt")
    s.add_argument("--capture", help="capture file for vehicle jobs that analyse an export (Zeflash or logger)")
    s.add_argument("--lab", action="store_true", help=argparse.SUPPRESS); s.set_defaults(f=cmd_run)
    s = sub.add_parser("scan"); s.add_argument("--product", choices=["ev_charger", "bess_ems", "iot_device"], default="ev_charger")
    s.add_argument("--scope", default=""); s.add_argument("--targets", default=""); s.add_argument("--asset")
    s.add_argument("--out", default="observations.json"); s.add_argument("--yes", action="store_true"); s.add_argument("--no-radio", action="store_true")
    s.add_argument("--lab", action="store_true", help="allow 127.0.0.0/8 (lab devices only)"); s.set_defaults(f=cmd_scan)
    s = sub.add_parser("lab"); s.set_defaults(f=cmd_lab)
    s = sub.add_parser("can-capture", help="listen-only capture to a candump file")
    s.add_argument("--iface", default="can0"); s.add_argument("--bitrate", type=int, default=500000); s.add_argument("--seconds", type=float, default=120)
    s.add_argument("--out", default="capture.log"); s.set_defaults(f=cmd_can_capture)
    s = sub.add_parser("can-analyze", help="analyse a candump file (e.g. a Zeflash export)")
    s.add_argument("--file", required=True); s.add_argument("--bitrate", type=int, default=500000)
    s.add_argument("--listen-only", action="store_true", help="the capture was taken in listen-only mode"); s.add_argument("--out", default="can-observations.json")
    s.set_defaults(f=cmd_can_analyze)
    s = sub.add_parser("can-demo", help="write a simulated capture for training")
    s.add_argument("--vehicle", choices=["ebus", "car"], default="ebus"); s.add_argument("--secure", action="store_true")
    s.add_argument("--seconds", type=float, default=30); s.add_argument("--out", default="demo.log"); s.set_defaults(f=cmd_can_demo)
    s = sub.add_parser("plant-analyze", help="analyse a plant capture (.pcap / .pcapng) offline")
    s.add_argument("--file", required=True); s.add_argument("--masters", default="", help="authorised SCADA / EMS IPs, comma separated")
    s.add_argument("--out", default="plant-observations.json"); s.set_defaults(f=cmd_plant_analyze)
    s = sub.add_parser("plant-demo", help="write a simulated plant capture for training")
    s.add_argument("--secure", action="store_true"); s.add_argument("--seconds", type=int, default=600)
    s.add_argument("--out", default="plant-demo.pcap"); s.set_defaults(f=cmd_plant_demo)
    s = sub.add_parser("status"); s.set_defaults(f=cmd_status)
    a = p.parse_args(argv)
    try:
        return a.f(a) or 0
    except (api.ApiError, ScopeError) as e:
        sys.exit(f"Error: {e}")
