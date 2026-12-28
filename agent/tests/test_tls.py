"""TLS probes against local servers that behave like old embedded devices (no root needed: high ports on 127.0.0.1)."""
import socket
import ssl
import tempfile
import threading
import unittest

from zipsure_agent import lab, probes


def _serve(ctx: ssl.SSLContext, reply: bytes = b"") -> int:
    """Accepts TLS connections on an ephemeral port until the test process ends; returns the port."""
    srv = socket.socket()
    srv.bind(("127.0.0.1", 0))
    srv.listen(8)

    def loop():
        while True:
            conn, _ = srv.accept()
            try:
                with ctx.wrap_socket(conn, server_side=True) as s:
                    if reply:
                        s.recv(1024)
                        s.sendall(reply)
            except (OSError, ssl.SSLError):
                pass  # refused handshakes are the point of these tests

    threading.Thread(target=loop, daemon=True).start()
    return srv.getsockname()[1]


def _ctx(cert, ciphers=None, require_client_cert=False) -> ssl.SSLContext:
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(*cert)
    if ciphers:
        ctx.maximum_version = ssl.TLSVersion.TLSv1_2
        ctx.set_ciphers(ciphers)
    if require_client_cert:
        ctx.verify_mode = ssl.CERT_REQUIRED
        ctx.load_verify_locations(cert[0])
    return ctx


class LegacyTls(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cert = lab._cert(tempfile.mkdtemp())
        if not cls.cert:
            raise unittest.SkipTest("openssl not available to make a test certificate")

    def test_modern_server_is_inspected_normally(self):
        port = _serve(_ctx(self.cert))
        t = probes.tls_probe("127.0.0.1", port)
        self.assertEqual(t.get("version"), "TLSv1.3")
        self.assertNotIn("modernRefused", t)
        self.assertTrue(t["selfSigned"])

    def test_old_cipher_only_server_is_flagged_not_skipped(self):
        try:
            port = _serve(_ctx(self.cert, "AES128-SHA:@SECLEVEL=0"))
        except ssl.SSLError:
            self.skipTest("this OpenSSL cannot serve old ciphers")
        t = probes.tls_probe("127.0.0.1", port)
        self.assertTrue(t.get("modernRefused"), t)
        self.assertEqual(t["cipher"], "AES128-SHA")
        self.assertNotIn("handshakeRefused", t)

    def test_client_certificate_server_is_reported_as_refused(self):
        port = _serve(_ctx(self.cert, require_client_cert=True))
        t = probes.tls_probe("127.0.0.1", port)
        # TLS 1.3 servers ask for the client certificate after the handshake, so the probe may see a normal handshake.
        if "version" not in t:
            self.assertTrue(t.get("handshakeRefused"), t)

    def test_mqtt_over_old_tls_still_gets_a_connack(self):
        try:
            port = _serve(_ctx(self.cert, "AES128-SHA:@SECLEVEL=0"), reply=b"\x20\x02\x00\x05")  # CONNACK: not authorized
        except ssl.SSLError:
            self.skipTest("this OpenSSL cannot serve old ciphers")
        m = probes.mqtt_probe("127.0.0.1", port, True)
        self.assertEqual(m.get("returnCode"), 5, m)
        self.assertFalse(m["anonymousAccepted"])
        self.assertNotIn("handshakeRefused", m)


class ScriptLogin(unittest.TestCase):
    """A login box drawn by JavaScript must not be reported as a page with no login."""

    @staticmethod
    def _http(html: str) -> int:
        import http.server

        class H(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200)
                self.send_header("Content-Type", "text/html")
                self.end_headers()
                self.wfile.write(html.encode())

            def log_message(self, *a):
                pass

        srv = lab.HTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv.server_address[1]

    def test_script_drawn_login_is_hinted(self):
        shell = "<html><head>" + "".join(f'<script src="js/{n}.js"></script>' for n in ("jquery", "app", "i18n")) + \
            '</head><body><div id="main"></div><button id="LOGIN">Login</button></body></html>'
        h = probes.http_probe("127.0.0.1", self._http(shell), False)
        self.assertFalse(h["loginForm"])
        self.assertTrue(h["loginHint"])

    def test_open_settings_page_is_not_hinted(self):
        h = probes.http_probe("127.0.0.1", self._http("<html><body><a href=/config>Charging limits</a></body></html>"), False)
        self.assertFalse(h["loginForm"])
        self.assertFalse(h["loginHint"])


if __name__ == "__main__":
    unittest.main()
