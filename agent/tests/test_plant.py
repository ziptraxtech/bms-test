import struct
import unittest

from zipsure_agent.plant import analyze, pcap, simulate
from zipsure_agent.plant.runner import run_plant_job


class Pcap(unittest.TestCase):
    def test_round_trip_and_sim_marker(self):
        pk = simulate.plant(seconds=10)
        back, sim = pcap.read(pcap.write(pk, simulated=True))
        self.assertTrue(sim)
        self.assertEqual([p.data for p in back], [p.data for p in pk])
        _, sim = pcap.read(pcap.write(pk))
        self.assertFalse(sim)

    def test_pcapng(self):
        p = simulate.tcp(1.5, "10.0.0.1", "10.0.0.2", 40000, 502, simulate.modbus(6))
        def block(t, body):
            body += b"\x00" * (-len(body) % 4)
            n = 12 + len(body)
            return struct.pack("<II", t, n) + body + struct.pack("<I", n)
        shb = block(0x0A0D0D0A, struct.pack("<IHHq", 0x1A2B3C4D, 1, 0, -1))
        idb = block(1, struct.pack("<HHI", 1, 0, 65535))
        ts = int(p.ts * 1e6)
        epb = block(6, struct.pack("<IIIII", 0, ts >> 32, ts & 0xFFFFFFFF, len(p.data), len(p.data)) + p.data)
        back, _ = pcap.read(shb + idb + epb)
        self.assertEqual(len(back), 1)
        self.assertAlmostEqual(back[0].ts, 1.5)
        self.assertEqual(back[0].data, p.data)

    def test_rejects_other_files(self):
        with self.assertRaises(ValueError):
            pcap.read(b"not a capture at all, just text....")


class Decode(unittest.TestCase):
    def obs(self, packets):
        return analyze.analyze(packets, "file", "t.pcap", "test", "x")

    def test_modbus_write_vs_read(self):
        o = self.obs([simulate.tcp(1, "10.0.0.9", "10.0.0.2", 40000, 502, simulate.modbus(3)),
                      simulate.tcp(2, "10.0.0.9", "10.0.0.2", 40000, 502, simulate.modbus(16, b"\x00\x01\x00\x01\x02\x00\x07"))])
        self.assertEqual([(c["code"], c["kind"], c["src"]) for c in o["commands"]], [("FC16 Write Multiple Registers", "write", "10.0.0.9")])

    def test_responses_are_not_commands(self):
        o = self.obs([simulate.tcp(1, "10.0.0.2", "10.0.0.9", 502, 40000, simulate.modbus(6))])
        self.assertEqual(o["commands"], [])
        self.assertEqual(o["flows"][0]["src"], "10.0.0.9")  # conversation listed client -> server

    def test_iec104_multiple_apdus_and_dnp3(self):
        pl = simulate.iec104(45) + simulate.iec104(105) + bytes([0x68, 4, 0x01, 0x00, 0x02, 0x00])  # + an S-frame
        o = self.obs([simulate.tcp(1, "10.0.0.5", "10.0.0.30", 42000, 2404, pl),
                      simulate.tcp(2, "10.0.0.5", "10.0.0.60", 43000, 20000, simulate.dnp3(13))])
        got = {(c["proto"], c["kind"]) for c in o["commands"]}
        self.assertEqual(got, {("IEC 60870-5-104", "operate"), ("IEC 60870-5-104", "restart"), ("DNP3", "restart")})

    def test_tls_on_control_port_and_public_ips(self):
        o = self.obs([simulate.tcp(1, "10.0.0.5", "10.0.0.20", 41000, 502, b"\x16\x03\x03\x00\x10" + bytes(16)),
                      simulate.tcp(2, "10.0.0.41", "8.8.8.8", 50000, 53, b"\x00" * 12, proto=17)])
        protos = {f["proto"] for f in o["flows"]}
        self.assertIn("Modbus TCP/TLS", protos)
        self.assertEqual([h["ip"] for h in o["hosts"] if h["public"]], ["8.8.8.8"])

    def test_vlan_tagged_frames(self):
        p = simulate.tcp(1, "10.0.0.9", "10.0.0.2", 40000, 502, simulate.modbus(5))
        p.data = p.data[:12] + b"\x81\x00\x00\x0a" + p.data[12:]
        self.assertEqual(self.obs([p])["commands"][0]["kind"], "write")


class Runner(unittest.TestCase):
    def test_file_job_needs_capture(self):
        with self.assertRaises(ValueError):
            run_plant_job({"scope": {"plant": {"source": "file"}}}, capture_file="")

    def test_file_job(self):
        import os, tempfile
        fd, path = tempfile.mkstemp(suffix=".pcap")
        with os.fdopen(fd, "wb") as f:
            f.write(pcap.write(simulate.plant(seconds=20), simulated=True))
        try:
            o = run_plant_job({"scope": {"plant": {"source": "file"}}}, capture_file=path, log=lambda *_: None)
        finally:
            os.remove(path)
        self.assertTrue(o["simulated"])
        self.assertEqual(o["sentPackets"], 0)
        self.assertTrue(o["startedAt"] and o["finishedAt"])


if __name__ == "__main__":
    unittest.main()
