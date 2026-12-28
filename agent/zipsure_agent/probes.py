"""Network probes. Every probe is read-only:
- TCP connect checks and short banner reads, no payloads beyond a protocol greeting
- HTTP GET / with no credentials, redirects not followed
- TLS handshakes (one normal, one limited to TLS 1.0/1.1, and an old-cipher retry when the normal one is refused)
- Modbus TCP: Read Device Identification (FC 43/14) and Read Holding Registers (FC 3, one register). Never a write.
- MQTT: CONNECT with no username, read CONNACK, DISCONNECT. No subscribe, no publish.
No passwords are ever tried."""
import http.client
import re
import socket
import ssl
import struct
import warnings
from concurrent.futures import ThreadPoolExecutor

TIMEOUT = 1.5

# Ports scanned on every host, with a service label. Chosen for chargers, BESS/EMS gear and their gateways.
PORTS = {
    21: "ftp", 22: "ssh", 23: "telnet", 80: "http", 102: "iec61850-mms", 443: "https", 502: "modbus",
    513: "rlogin", 1883: "mqtt", 1900: "upnp", 2404: "iec104", 3389: "rdp", 4840: "opcua", 5900: "vnc",
    5938: "teamviewer", 7070: "anydesk", 7547: "tr069", 8080: "http-alt", 8443: "https-alt", 8883: "mqtts",
    9000: "http-alt", 20000: "dnp3", 47808: "bacnet",
}
HTTP_PORTS = {80: False, 8080: False, 9000: False, 443: True, 8443: True}
TLS_PORTS = {443, 8443, 8883}
BANNER_PORTS = {21, 22, 23}


def tcp_open(ip: str, port: int, timeout: float = 0.6) -> bool:
    try:
        with socket.create_connection((ip, port), timeout=timeout):
            return True
    except OSError:
        return False


def scan_host(ip: str, ports=PORTS, workers: int = 16) -> list:
    with ThreadPoolExecutor(max_workers=workers) as ex:
        res = list(ex.map(lambda p: (p, tcp_open(ip, p)), ports))
    return [p for p, ok in res if ok]


def banner(ip: str, port: int) -> str:
    try:
        with socket.create_connection((ip, port), timeout=TIMEOUT) as s:
            s.settimeout(1.0)
            data = s.recv(160)
        text = data.decode("latin-1")
        # Telnet option negotiation bytes are noise for a report.
        return re.sub(r"[^\x20-\x7e]", "", text).strip()[:120]
    except OSError:
        return ""


def _unverified_ctx():
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


def _legacy_ctx():
    """Unverified context that also offers TLS 1.0-1.2 and old ciphers (RSA key exchange, SHA-1, CBC).
    Used only after a normal handshake is refused, so old devices can still be inspected instead of skipped."""
    ctx = _unverified_ctx()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", DeprecationWarning)
        try:
            ctx.minimum_version = ssl.TLSVersion.TLSv1
        except (ValueError, AttributeError):
            pass
    try:
        ctx.set_ciphers("ALL:@SECLEVEL=0")
    except ssl.SSLError:
        pass
    return ctx


def http_probe(ip: str, port: int, use_tls: bool) -> dict:
    out = _http_probe(ip, port, use_tls, _unverified_ctx() if use_tls else None)
    if use_tls and out["status"] is None and "SSL" in out.get("error", ""):
        retry = _http_probe(ip, port, True, _legacy_ctx())
        if retry["status"] is not None:
            retry["legacyTlsOnly"] = True
            return retry
    return out


def _http_probe(ip: str, port: int, use_tls: bool, ctx) -> dict:
    out = {"port": port, "tls": use_tls, "status": None, "loginForm": False, "basicAuth": False, "redirectsToHttps": False}
    try:
        conn = (http.client.HTTPSConnection(ip, port, timeout=TIMEOUT, context=ctx) if use_tls
                else http.client.HTTPConnection(ip, port, timeout=TIMEOUT))
        conn.request("GET", "/", headers={"User-Agent": "ZipsureAgent/0.1 (authorised site test)", "Accept": "text/html"})
        r = conn.getresponse()
        body = r.read(65536).decode("utf-8", "replace")
        conn.close()
        out["status"] = r.status
        if r.getheader("Server"):
            out["server"] = r.getheader("Server")[:120]
        m = re.search(r"<title[^>]*>(.*?)</title>", body, re.I | re.S)
        if m:
            out["title"] = re.sub(r"\s+", " ", m.group(1)).strip()[:200]
        out["basicAuth"] = r.status == 401 and bool(r.getheader("WWW-Authenticate"))
        out["loginForm"] = bool(re.search(r"<input[^>]+type=[\"']?password", body, re.I))
        if not out["loginForm"] and r.status == 200:
            # Many devices draw their login box with JavaScript, so the HTML has no password field. A page that says
            # "login" or is little more than script tags is flagged so the report asks for a manual check
            # instead of claiming the page opens without a login.
            text = re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", body, flags=re.I | re.S)
            scripts = len(re.findall(r"<script\b", body, re.I))
            out["loginHint"] = bool(re.search(r"\b(log ?in|sign ?in|password|passwd|username)\b", body, re.I)) or (scripts >= 3 and len(text.split()) < 40)
        loc = r.getheader("Location") or ""
        out["redirectsToHttps"] = 300 <= r.status < 400 and loc.lower().startswith("https://")
        # A redirect to a login page counts as a login.
        if 300 <= r.status < 400 and re.search(r"login|signin|auth", loc, re.I):
            out["loginForm"] = True
    except (OSError, http.client.HTTPException, ssl.SSLError) as e:
        out["error"] = str(e)[:200]
    return out


def _handshake(ip: str, port: int, ctx):
    with socket.create_connection((ip, port), timeout=TIMEOUT) as raw:
        with ctx.wrap_socket(raw, server_hostname=ip) as s:
            return s.version(), (s.cipher() or ("",))[0]


def tls_probe(ip: str, port: int) -> dict:
    out = {"port": port}
    modern = True
    try:
        out["version"], out["cipher"] = _handshake(ip, port, _unverified_ctx())
    except ssl.SSLError as e:
        # Refused with today's settings. Retry with old protocols and ciphers: if that works, the device only
        # speaks outdated TLS; if it still fails, it may want a client certificate. Either way, say so.
        try:
            out["version"], out["cipher"] = _handshake(ip, port, _legacy_ctx())
            out["modernRefused"] = True
            modern = False
        except (OSError, ssl.SSLError):
            out["error"] = str(e)[:200]
            out["handshakeRefused"] = True
            return out
    except OSError as e:
        out["error"] = str(e)[:200]
        return out
    # Second handshake with full verification tells us why a certificate would be rejected.
    try:
        ctx = ssl.create_default_context() if modern else _legacy_ctx()
        ctx.verify_mode = ssl.CERT_REQUIRED
        ctx.load_default_certs()
        ctx.check_hostname = False
        with socket.create_connection((ip, port), timeout=TIMEOUT) as raw:
            with ctx.wrap_socket(raw, server_hostname=ip):
                out["selfSigned"] = False
                out["certExpired"] = False
    except ssl.SSLCertVerificationError as e:
        msg = (e.verify_message or str(e)).lower()
        out["certExpired"] = "expired" in msg
        out["selfSigned"] = "self" in msg or "unable to get local issuer" in msg
    except (OSError, ssl.SSLError):
        pass
    # Does it still accept TLS 1.0 / 1.1? Left unset when this machine's OpenSSL cannot offer them.
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", DeprecationWarning)
            ctx = _unverified_ctx()
            ctx.minimum_version = ssl.TLSVersion.TLSv1
            ctx.maximum_version = ssl.TLSVersion.TLSv1_1
            ctx.set_ciphers("DEFAULT:@SECLEVEL=0")
        with socket.create_connection((ip, port), timeout=TIMEOUT) as raw:
            with ctx.wrap_socket(raw, server_hostname=ip):
                out["legacyAccepted"] = True
    except ssl.SSLError as e:
        msg = str(e).upper()
        client_cannot = ("NO_PROTOCOLS_AVAILABLE" in msg or "UNSUPPORTED_PROTOCOL" in msg) and "ALERT" not in msg
        if not client_cannot:  # the device refused the old protocol
            out["legacyAccepted"] = False
    except (OSError, ValueError):
        pass
    return out


def _modbus_request(s, tid: int, unit: int, pdu: bytes):
    s.sendall(struct.pack(">HHHB", tid, 0, len(pdu) + 1, unit) + pdu)
    head = s.recv(7)
    if len(head) < 7:
        return None
    _, _, length, _ = struct.unpack(">HHHB", head)
    body = b""
    while len(body) < length - 1:
        chunk = s.recv(length - 1 - len(body))
        if not chunk:
            break
        body += chunk
    return body


def modbus_probe(ip: str, port: int = 502) -> dict:
    out = {"port": port, "reachable": False, "readOk": False}
    try:
        with socket.create_connection((ip, port), timeout=TIMEOUT) as s:
            s.settimeout(TIMEOUT)
            out["reachable"] = True
            for unit in (1, 255):
                # FC 43 / MEI 14: Read Device Identification, basic objects.
                r = _modbus_request(s, 1, unit, bytes([0x2B, 0x0E, 0x01, 0x00]))
                if r and r[0] == 0x2B and len(r) >= 7:
                    n, pos, names = r[6], 7, []
                    for _ in range(n):
                        if pos + 2 > len(r):
                            break
                        ln = r[pos + 1]
                        names.append(r[pos + 2: pos + 2 + ln].decode("latin-1", "replace"))
                        pos += 2 + ln
                    out["readOk"] = True
                    out["deviceId"] = " ".join(x for x in names if x)[:120]
                    return out
                # FC 3: Read Holding Registers, address 0, one register.
                r = _modbus_request(s, 2, unit, bytes([0x03, 0x00, 0x00, 0x00, 0x01]))
                if r and r[0] == 0x03:
                    out["readOk"] = True
                    return out
                if r and r[0] & 0x80 and len(r) > 1:
                    out["exceptionCode"] = r[1]
    except OSError:
        pass
    return out


def mqtt_probe(ip: str, port: int, use_tls: bool) -> dict:
    out = {"port": port, "tls": use_tls, "anonymousAccepted": False}
    client_id = b"zsa-probe"
    var = b"\x00\x04MQTT\x04\x02\x00\x1e"  # MQTT 3.1.1, clean session, keepalive 30 s, no username/password
    payload = struct.pack(">H", len(client_id)) + client_id
    pkt = bytes([0x10, len(var) + len(payload)]) + var + payload
    # With TLS, a refused handshake is retried once with old protocols and ciphers (see _legacy_ctx).
    for ctx in ((_unverified_ctx(), _legacy_ctx()) if use_tls else (None,)):
        try:
            _mqtt_connect(ip, port, ctx, pkt, out)
            return out
        except ssl.SSLError:  # subclass of OSError, so caught first
            continue
        except OSError:
            return out
    out["handshakeRefused"] = True
    return out


def _mqtt_connect(ip: str, port: int, ctx, pkt: bytes, out: dict) -> None:
    raw = socket.create_connection((ip, port), timeout=TIMEOUT)
    try:
        s = ctx.wrap_socket(raw, server_hostname=ip) if ctx else raw
    except BaseException:
        raw.close()
        raise
    with s:
        s.settimeout(TIMEOUT)
        s.sendall(pkt)
        r = s.recv(4)
        if len(r) >= 4 and r[0] == 0x20:
            out["returnCode"] = r[3]
            out["anonymousAccepted"] = r[3] == 0
            s.sendall(b"\xe0\x00")


def probe_host(ip: str, is_target: bool, ports=PORTS) -> dict:
    open_ports = scan_host(ip, ports)
    host = {"ip": ip, "isTarget": is_target, "openPorts": [], "http": [], "tls": [], "modbus": None, "mqtt": []}
    for p in open_ports:
        entry = {"port": p, "service": PORTS.get(p, "unknown")}
        if p in BANNER_PORTS:
            b = banner(ip, p)
            if b:
                entry["banner"] = b
        host["openPorts"].append(entry)
        if p in HTTP_PORTS:
            host["http"].append(http_probe(ip, p, HTTP_PORTS[p]))
        if p in TLS_PORTS:
            host["tls"].append(tls_probe(ip, p))
        if p == 502:
            host["modbus"] = modbus_probe(ip, p)
        if p in (1883, 8883):
            host["mqtt"].append(mqtt_probe(ip, p, p == 8883))
    return host
