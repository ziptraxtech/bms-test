"""Runs a grid-plant job: listen on a mirror port (Linux) or read a capture file, then summarise. Never transmits."""
import platform
from datetime import datetime, timezone

from .. import VERSION
from . import analyze, capture, pcap


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def run_plant_job(job: dict, capture_file: str = "", log=print) -> dict:
    cfg = job["scope"]["plant"]
    plat = f"{platform.system()} {platform.release()}"
    started = _now()
    errors, sent, simulated = [], 0, False
    if cfg.get("source") == "file":
        if not capture_file:
            raise ValueError("This job analyses a capture file. Run with --capture FILE (.pcap or .pcapng).")
        with open(capture_file, "rb") as f:
            packets, simulated = pcap.read(f.read())
        log(f"Loaded {len(packets)} packets from {capture_file}")
        source, iface = "file", capture_file.rsplit("/", 1)[-1]
    else:
        iface, seconds = cfg.get("iface", "eth1"), float(cfg.get("seconds", 600))
        log(f"Listening on {iface} for {int(seconds)} s. Nothing is sent.")
        packets, tx = capture.capture(iface, seconds, log=log)
        source = "live"
        if tx is None:
            errors.append("Could not read the interface's transmit counter")
        elif tx > 0:
            sent = tx
            errors.append(f"The interface transmitted {tx} packet(s) during the capture (operating system traffic); give it no IP address")
    obs = analyze.analyze(packets, source, iface, plat, VERSION, sent_packets=sent, simulated=simulated or bool(job.get("simulated", False)))
    obs["startedAt"], obs["finishedAt"] = started, _now()
    obs["errors"] += errors
    return obs
