"""zipsure-agent command line.

  zipsure-agent pair --server https://zipsureai.com/cybersafe --code ABCD2345 [--name "Site kit 1"]
  zipsure-agent run [--once] [--yes]          poll for jobs and run them
  zipsure-agent scan --scope 192.168.1.0/24 --targets 192.168.1.20 --out obs.json   offline scan, no server
  zipsure-agent lab                           start mock site devices on 127.0.0.2 / 127.0.0.3
  zipsure-agent status                        show pairing and last contact
"""
import argparse
import json
import platform
import sys
import time

from . import VERSION, api, lab as labmod
from .runner import run_job
from .scope import ScopeError

POLL_SECONDS = 10


def _confirm(job: dict, assume_yes: bool) -> bool:
    print("\n=== Zipsure test job ===")
    print(f"  Product : {job['productType']}")
    print(f"  Asset   : {job['assetId']}  at  {job['siteName']}")
    print(f"  Scope   : {job['scope']['scope']}")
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
        "platform": f"{platform.system()} {platform.release()}", "version": VERSION})
    api.save_config({"server": a.server.rstrip("/"), "token": res["token"], "agentId": res["agentId"], "name": res["name"]})
    print(f"Paired as \"{res['name']}\". Token saved to {api.CONFIG}")


def _cfg():
    cfg = api.load_config()
    if not cfg.get("token"):
        sys.exit("Not paired. Run: zipsure-agent pair --server https://... --code XXXXXXXX")
    return cfg


def cmd_run(a):
    cfg = _cfg()
    print(f"Zipsure agent {VERSION} polling {cfg['server']} (Ctrl+C to stop)")
    while True:
        try:
            job = api.call(cfg["server"], "/api/agent/jobs/next", cfg["token"], body={"version": VERSION})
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
                    obs = run_job(job, lab=a.lab)
                    res = api.call(cfg["server"], path, cfg["token"], body={"observations": obs}, timeout=60)
                    print(f"Report {res.get('reportId')} issued: {res.get('verdict')} (grade {res.get('grade')})")
                except ScopeError as e:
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


def cmd_status(a):
    cfg = api.load_config()
    print(json.dumps({k: v for k, v in cfg.items() if k != "token"} | {"paired": bool(cfg.get("token"))}, indent=2))


def main(argv=None):
    p = argparse.ArgumentParser(prog="zipsure-agent", description="Zipsure AI on-site test agent")
    p.add_argument("--version", action="version", version=VERSION)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("pair"); s.add_argument("--server", required=True); s.add_argument("--code", required=True); s.add_argument("--name"); s.set_defaults(f=cmd_pair)
    s = sub.add_parser("run"); s.add_argument("--once", action="store_true"); s.add_argument("--yes", action="store_true", help="skip the on-site confirmation prompt")
    s.add_argument("--lab", action="store_true", help=argparse.SUPPRESS); s.set_defaults(f=cmd_run)
    s = sub.add_parser("scan"); s.add_argument("--product", choices=["ev_charger", "bess_ems"], default="ev_charger")
    s.add_argument("--scope", required=True); s.add_argument("--targets", default=""); s.add_argument("--asset")
    s.add_argument("--out", default="observations.json"); s.add_argument("--yes", action="store_true"); s.add_argument("--no-radio", action="store_true")
    s.add_argument("--lab", action="store_true", help="allow 127.0.0.0/8 (lab devices only)"); s.set_defaults(f=cmd_scan)
    s = sub.add_parser("lab"); s.set_defaults(f=cmd_lab)
    s = sub.add_parser("status"); s.set_defaults(f=cmd_status)
    a = p.parse_args(argv)
    try:
        return a.f(a) or 0
    except (api.ApiError, ScopeError) as e:
        sys.exit(f"Error: {e}")
