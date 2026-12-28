import unittest

from zipsure_agent.netinfo import parse_arp


class Arp(unittest.TestCase):
    def test_macos(self):
        out = ("? (192.168.1.1) at 3c:84:6a:1:2:3 on en0 ifscope [ethernet]\n"
               "? (192.168.1.9) at (incomplete) on en0 ifscope [ethernet]\n"
               "? (192.168.1.255) at ff:ff:ff:ff:ff:ff on en0 ifscope [ethernet]\n"
               "? (224.0.0.251) at 1:0:5e:0:0:fb on en0 ifscope permanent [ethernet]\n")
        self.assertEqual(parse_arp(out), ["192.168.1.1", "224.0.0.251"])  # multicast is dropped later by describe()

    def test_linux_ip_neigh(self):
        out = ("192.168.0.1 dev wlan0 lladdr a0:b1:c2:d3:e4:f5 REACHABLE\n"
               "192.168.0.20 dev wlan0  FAILED\n"
               "fe80::1 dev wlan0 lladdr a0:b1:c2:d3:e4:f5 router STALE\n")
        self.assertEqual(parse_arp(out), ["192.168.0.1"])

    def test_windows(self):
        out = ("Interface: 192.168.1.4 --- 0x5\n  Internet Address      Physical Address      Type\n"
               "  192.168.1.1           3c-84-6a-01-02-03     dynamic\n  192.168.1.255         ff-ff-ff-ff-ff-ff     static\n")
        self.assertEqual(parse_arp(out), ["192.168.1.1"])


if __name__ == "__main__":
    unittest.main()
