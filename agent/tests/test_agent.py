import json
import unittest

from zipsure_agent import lab, radio
from zipsure_agent.runner import run_job
from zipsure_agent.scope import ScopeError, expand, check_targets


class Scope(unittest.TestCase):
    def test_private_ranges_allowed(self):
        self.assertEqual(len(expand("192.168.1.0/24")), 254)
        self.assertEqual(expand("10.0.0.5, 172.16.3.9"), ["10.0.0.5", "172.16.3.9"])

    def test_public_and_large_ranges_refused(self):
        for bad in ["8.8.8.8", "192.168.0.0/16", "100.64.0.1", "127.0.0.1", "0.0.0.0", "", "fe80::1", "example.com"]:
            with self.assertRaises(ScopeError, msg=bad):
                expand(bad)

    def test_loopback_only_in_lab(self):
        self.assertEqual(expand("127.0.0.2", lab=True), ["127.0.0.2"])

    def test_targets_must_be_in_scope(self):
        with self.assertRaises(ScopeError):
            check_targets(["192.168.2.1"], expand("192.168.1.0/30"))


class Radio(unittest.TestCase):
    def test_nmcli_parse(self):
        out = "ZB-Charger-Setup::AA\\:BB\\:CC\\:DD\\:EE\\:01:82\nSiteNet:WPA2:AA\\:BB\\:CC\\:DD\\:EE\\:02:60\n"
        nets = radio.parse_nmcli(out)
        self.assertEqual(nets[0], {"ssid": "ZB-Charger-Setup", "security": "open", "bssid": "AA:BB:CC:DD:EE:01", "signal": 82})
        self.assertEqual(nets[1]["security"], "WPA2")

    def test_netsh_parse(self):
        out = "SSID 1 : SiteNet\n    Network type : Infrastructure\n    Authentication : WPA2-Personal\n    BSSID 1 : aa:bb:cc:dd:ee:02\nSSID 2 : Guest\n    Authentication : Open\n"
        nets = radio.parse_netsh(out)
        self.assertEqual([n["security"] for n in nets], ["WPA2-Personal", "open"])


@unittest.skipUnless(lab.can_bind(), "needs permission to bind low ports on 127.0.0.2")
class LabScan(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.servers = lab.start()

    @classmethod
    def tearDownClass(cls):
        lab.stop(cls.servers)

    def test_open_and_hardened_chargers(self):
        job = {"scope": {"scope": "127.0.0.2, 127.0.0.3", "targets": ["127.0.0.2"]}}
        obs = run_job(job, lab=True, radios=False, log=lambda *_: None)
        hosts = {h["ip"]: h for h in obs["hosts"]}
        open_c, hard = hosts["127.0.0.2"], hosts["127.0.0.3"]
        self.assertEqual(sorted(p["port"] for p in open_c["openPorts"]), [23, 80, 502, 1883])
        self.assertTrue(open_c["modbus"]["readOk"])
        self.assertIn("DC60-LM", open_c["modbus"]["deviceId"])
        self.assertTrue(open_c["mqtt"][0]["anonymousAccepted"])
        self.assertFalse(open_c["http"][0]["loginForm"])
        self.assertTrue(hard["http"][0]["loginForm"])
        if hard["tls"]:
            self.assertTrue(hard["tls"][0]["selfSigned"])
            self.assertFalse(hard["tls"][0]["legacyAccepted"])
        with open("/tmp/zsa-lab-observations.json", "w") as f:
            json.dump(obs, f)


if __name__ == "__main__":
    unittest.main()
