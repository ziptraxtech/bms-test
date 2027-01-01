"""Browser approval: the agent asks for a code, opens the link, and waits until someone clicks Connect."""
import io
import os
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest import mock

from zipsure_agent import api, cli


class Connect(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.cfg = mock.patch.object(api, "CONFIG", api.Path(self.tmp.name) / "config.json")
        self.cfg.start()
        mock.patch.object(cli, "_network", return_value={}).start()

    def tearDown(self):
        mock.patch.stopall()
        self.tmp.cleanup()

    def fake_server(self, answers):
        calls = []

        def call(server, path, token="", body=None, **_):
            calls.append(path)
            if path == "/api/agent/connect":
                return {"code": "ZQ4BSNY9", "secret": "zsc_s", "url": server + "/connect/ZQ4BSNY9", "expiresIn": 600, "interval": 3}
            a = answers.pop(0)
            if isinstance(a, Exception):
                raise a
            return a
        return call, calls

    def test_waits_then_saves_the_token(self):
        call, calls = self.fake_server([{"pending": True}, api.ApiError("Cannot reach", 0), {"token": "zsa_t", "agentId": "a1", "name": "MacBook"}])
        opened = []
        with mock.patch.object(api, "call", call), redirect_stdout(io.StringIO()) as out:
            cfg = cli.connect("https://example.test", "MacBook", wait=lambda s: None, opener=lambda u: opened.append(u) or True)
        self.assertEqual(cfg["token"], "zsa_t")
        self.assertEqual(api.load_config()["agentId"], "a1")
        self.assertEqual(opened, ["https://example.test/connect/ZQ4BSNY9"])
        self.assertIn("ZQ4B-SNY9", out.getvalue())
        self.assertEqual(calls.count("/api/agent/connect/poll"), 3)  # a dropped connection doesn't end the wait

    def test_declined_stops_without_saving(self):
        call, _ = self.fake_server([api.ApiError("403: Declined in the browser.", 403)])
        with mock.patch.object(api, "call", call), redirect_stdout(io.StringIO()), self.assertRaises(SystemExit) as e:
            cli.connect("https://example.test", wait=lambda s: None, opener=lambda u: True)
        self.assertIn("Declined", str(e.exception))
        self.assertEqual(api.load_config(), {})

    def test_no_text_browser_over_ssh(self):
        with mock.patch.object(cli.sys, "platform", "linux"), mock.patch.dict(os.environ, {"DISPLAY": ":0", "SSH_CONNECTION": "1 2 3 4"}):
            self.assertFalse(cli._can_open_browser())
        with mock.patch.object(cli.sys, "platform", "darwin"):
            self.assertTrue(cli._can_open_browser())

    def test_run_connects_only_when_not_connected(self):
        with mock.patch.object(cli, "connect", return_value={"token": "new"}) as c:
            self.assertEqual(cli._cfg("https://example.test")["token"], "new")
            api.save_config({"server": "https://example.test", "token": "old"})
            self.assertEqual(cli._cfg("https://example.test")["token"], "old")
        self.assertEqual(c.call_count, 1)


if __name__ == "__main__":
    unittest.main()
