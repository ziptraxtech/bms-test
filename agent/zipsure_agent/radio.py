"""Passive Wi-Fi and Bluetooth scans: list what is broadcasting, connect to nothing."""
import asyncio
import json
import platform
import re
import shutil
import subprocess


def _run(cmd: list, timeout: int = 20) -> str:
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


def parse_nmcli(out: str) -> list:
    nets = []
    for line in out.splitlines():
        # nmcli -t escapes ':' inside fields as '\:'
        parts = re.split(r"(?<!\\):", line)
        if len(parts) < 4:
            continue
        ssid, security, bssid, signal = (p.replace("\\:", ":") for p in parts[:4])
        nets.append({"ssid": ssid, "security": security.strip() or "open", "bssid": bssid, "signal": int(signal) if signal.isdigit() else None})
    return nets


def parse_netsh(out: str) -> list:
    nets, cur = [], None
    for line in out.splitlines():
        line = line.strip()
        m = re.match(r"^SSID \d+ : (.*)$", line)
        if m:
            cur = {"ssid": m.group(1), "security": "open"}
            nets.append(cur)
        elif cur is not None and line.startswith("Authentication"):
            auth = line.split(":", 1)[1].strip()
            cur["security"] = "open" if auth.lower() == "open" else auth
        elif cur is not None and line.startswith("BSSID") and "bssid" not in cur:
            cur["bssid"] = line.split(":", 1)[1].strip()
    return nets


def wifi_scan() -> dict:
    system = platform.system()
    if system == "Linux" and shutil.which("nmcli"):
        _run(["nmcli", "dev", "wifi", "rescan"], 15)
        return {"supported": True, "networks": parse_nmcli(_run(["nmcli", "-t", "-f", "SSID,SECURITY,BSSID,SIGNAL", "dev", "wifi", "list"]))}
    if system == "Windows":
        return {"supported": True, "networks": parse_netsh(_run(["netsh", "wlan", "show", "networks", "mode=bssid"]))}
    if system == "Darwin":
        data = _run(["system_profiler", "SPAirPortDataType", "-json"], 30)
        try:
            ifaces = json.loads(data)["SPAirPortDataType"][0]["spairport_airport_interfaces"]
            nets = []
            for i in ifaces:
                for n in i.get("spairport_airport_other_local_wireless_networks", []):
                    sec = n.get("spairport_security_mode", "open").replace("spairport_security_mode_", "")
                    nets.append({"ssid": n.get("_name", ""), "security": "open" if sec == "none" else sec})
            return {"supported": True, "networks": nets}
        except (ValueError, KeyError, IndexError):
            pass
    return {"supported": False, "networks": []}


def ble_scan(seconds: float = 6.0) -> dict:
    try:
        from bleak import BleakScanner  # optional dependency
    except ImportError:
        return {"supported": False, "devices": []}

    async def go():
        found = await BleakScanner.discover(timeout=seconds, return_adv=True)
        return [{"name": (adv.local_name or d.name or ""), "address": d.address, "rssi": adv.rssi} for d, adv in found.values()]

    try:
        return {"supported": True, "devices": [d for d in asyncio.run(go()) if d["name"]][:200]}
    except Exception:  # adapter off, permissions, no Bluetooth hardware
        return {"supported": False, "devices": []}
