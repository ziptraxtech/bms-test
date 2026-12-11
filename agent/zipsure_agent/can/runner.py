"""Runs a vehicle CAN job: listen-only capture (or an imported capture), passive analysis,
then optional on-site read-only diagnostics."""
import platform

from . import analyze, bus as canbus, diag
from .frames import parse_candump


def _ask(prompt: str, assume_yes: bool) -> bool:
    if assume_yes:
        return False  # never start transmitting unattended
    try:
        return input(prompt).strip().lower() == "yes"
    except EOFError:
        return False


def run_vehicle_job(job: dict, capture_file: str = "", assume_yes: bool = False, log=print, bus=None) -> dict:
    can = job["scope"]["can"]
    source, iface, bitrate = can.get("source", "socketcan"), can.get("iface", "can0"), int(can.get("bitrate", 500000))
    plat = f"{platform.system()} {platform.release()}"
    errors = []

    if source == "file":
        if not capture_file:
            raise ValueError("This job analyses a capture file (for example a Zeflash export). Run with --capture FILE.")
        with open(capture_file, encoding="utf-8", errors="replace") as f:
            frames = parse_candump(f.read())
        listen_only = bool(can.get("captureListenOnly", False)) or None
        log(f"Loaded {len(frames)} frames from {capture_file}")
    else:
        listen_only = canbus.listen_only_state(iface) if bus is None else True
        if listen_only is False:
            raise ValueError(f"{iface} is not in listen-only mode. Run: sudo ip link set {iface} down && "
                             f"sudo ip link set {iface} type can bitrate {bitrate} listen-only on && sudo ip link set {iface} up")
        if listen_only is None:
            errors.append("Could not confirm listen-only mode on the interface")
        b = bus or canbus.SocketCANBus(iface)
        log(f"Listening on {iface} at {bitrate} bit/s for {can.get('seconds', 120)} s (listen-only)")
        frames = canbus.capture(b, float(can.get("seconds", 120)), log=log)
        if bus is None:
            b.close()

    obs = analyze.analyze(frames, bitrate, listen_only, source, iface, plat)
    obs["simulated"] = bool(job.get("simulated", False))
    obs["errors"] += errors

    if can.get("active"):
        if source == "file":
            obs["errors"].append("On-site diagnostic reads need a live interface; skipped for an imported capture")
        else:
            print("\nOn-site diagnostic reads (read-only, whitelisted requests only).")
            print(f"  Vehicle parked, ignition on, motor off. Switch {iface} out of listen-only for this step:")
            print(f"  sudo ip link set {iface} down && sudo ip link set {iface} type can bitrate {bitrate} listen-only off && sudo ip link set {iface} up")
            if bus is not None or _ask("Ready to send the read-only requests? Type 'yes': ", assume_yes):
                if bus is None and canbus.listen_only_state(iface):
                    obs["errors"].append("Interface still in listen-only; diagnostic reads skipped")
                else:
                    b = bus or canbus.SocketCANBus(iface)
                    obs["active"] = diag.run_active(b, obs["protocol"], log=log)
                    if bus is None:
                        b.close()
                    print(f"  Done. Put {iface} back in listen-only before leaving it connected.")
            else:
                obs["errors"].append("Tester did not confirm the on-site diagnostic reads; skipped")
    return obs
