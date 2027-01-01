"""Talks to the Zipsure server: connecting, job polling, result upload. HTTPS only, except localhost."""
import json
import os
import stat
import urllib.error
import urllib.request
from pathlib import Path

from . import VERSION

CONFIG = Path(os.environ.get("ZIPSURE_AGENT_CONFIG", Path.home() / ".config" / "zipsure-agent" / "config.json"))


class ApiError(RuntimeError):
    def __init__(self, msg: str, status: int = 0):
        super().__init__(msg)
        self.status = status  # HTTP status, or 0 when the server could not be reached


def load_config() -> dict:
    try:
        return json.loads(CONFIG.read_text())
    except (OSError, ValueError):
        return {}


def save_config(cfg: dict) -> None:
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    CONFIG.write_text(json.dumps(cfg, indent=2))
    try:
        os.chmod(CONFIG, stat.S_IRUSR | stat.S_IWUSR)  # the token is a secret
    except OSError:
        pass


def _check_server(server: str) -> str:
    server = server.rstrip("/")
    local = server.startswith(("http://localhost", "http://127.0.0.1"))
    if not server.startswith("https://") and not local:
        raise ApiError("The server address must start with https://")
    return server


def call(server: str, path: str, token: str = "", body=None, method: str = "GET", timeout: int = 30):
    server = _check_server(server)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(server + path, data=data, method=method if data is None else "POST")
    req.add_header("User-Agent", f"ZipsureAgent/{VERSION}")
    req.add_header("Accept", "application/json")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read()).get("error", e.reason)
        except ValueError:
            msg = e.reason
        raise ApiError(f"{e.code}: {msg}", e.code) from None
    except urllib.error.URLError as e:
        raise ApiError(f"Cannot reach {server}: {e.reason}") from None
