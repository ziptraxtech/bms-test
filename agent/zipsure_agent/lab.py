"""Mock site devices on loopback addresses, for demos, training and tests. Needs permission to bind
low ports (run as root/Administrator, or inside a container).

  127.0.0.2  "open" charger:  Telnet, web admin with no login, Modbus answering reads, anonymous MQTT
  127.0.0.3  "hardened" charger: HTTPS web admin with a login form (self-signed cert), nothing else
"""
import http.server
import os
import shutil
import socket
import socketserver
import ssl
import struct
import subprocess
import tempfile
import threading

OPEN, HARDENED = "127.0.0.2", "127.0.0.3"


class HTTPServer(http.server.ThreadingHTTPServer):
    """ThreadingHTTPServer without its reverse-DNS lookup of the host name, which can stall for half a minute."""
    def server_bind(self):
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]


class _TCP(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def handle_error(self, request, client_address):  # probes hang up early by design
        pass


class Telnet(socketserver.BaseRequestHandler):
    def handle(self):
        self.request.sendall(b"\xff\xfb\x01\xff\xfb\x03ChargerOS 2.1 login: ")


class Modbus(socketserver.BaseRequestHandler):
    def handle(self):
        s = self.request
        while True:
            head = s.recv(7)
            if len(head) < 7:
                return
            tid, _, ln, unit = struct.unpack(">HHHB", head)
            pdu = s.recv(ln - 1)
            if pdu[:2] == b"\x2b\x0e":
                objs = [b"ZB-Labs", b"DC60-LM", b"v1.4"]
                body = b"\x2b\x0e\x01\x01\x00\x00" + bytes([len(objs)])
                for i, o in enumerate(objs):
                    body += bytes([i, len(o)]) + o
            elif pdu[:1] == b"\x03":
                body = b"\x03\x02\x00\x40"
            else:
                body = bytes([pdu[0] | 0x80, 0x01])
            s.sendall(struct.pack(">HHHB", tid, 0, len(body) + 1, unit) + body)


class Mqtt(socketserver.BaseRequestHandler):
    def handle(self):
        if self.request.recv(64)[:1] == b"\x10":
            self.request.sendall(b"\x20\x02\x00\x00")  # CONNACK, accepted, no credentials needed


def _page(body: str, login: bool):
    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            html = f"<html><head><title>{body}</title></head><body>" + (
                "<form><input name=u><input type=password name=p></form>" if login else "<a href=/config>Charging limits</a>") + "</body></html>"
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(html.encode())

        def log_message(self, *a):
            pass
    return H


def _cert(tmp: str):
    if not shutil.which("openssl"):
        return None
    key, crt = os.path.join(tmp, "k.pem"), os.path.join(tmp, "c.pem")
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", crt, "-days", "2",
                    "-subj", "/CN=charger.local"], capture_output=True, check=True)
    return crt, key


def start() -> list:
    servers = []

    def serve(addr, port, handler, tls=None):
        srv = (HTTPServer if issubclass(handler, http.server.BaseHTTPRequestHandler) else _TCP)((addr, port), handler)
        srv.daemon_threads = True
        srv.handle_error = lambda *a: None
        if tls:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(*tls)
            srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        servers.append(srv)

    serve(OPEN, 23, Telnet)
    serve(OPEN, 80, _page("Charger setup", login=False))
    serve(OPEN, 502, Modbus)
    serve(OPEN, 1883, Mqtt)
    tls = _cert(tempfile.mkdtemp())
    if tls:
        serve(HARDENED, 443, _page("Charger sign in", login=True), tls=tls)
    else:
        serve(HARDENED, 80, _page("Charger sign in", login=True))
    return servers


def stop(servers: list) -> None:
    for s in servers:
        s.shutdown()
        s.server_close()


def can_bind() -> bool:
    try:
        with socket.socket() as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            s.bind((OPEN, 23))
        return True
    except OSError:
        return False
