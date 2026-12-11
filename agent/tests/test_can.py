import json
import unittest

from zipsure_agent.can import analyze, bus, diag, j1939, simulate
from zipsure_agent.can.frames import Frame, parse_candump, write_candump
from zipsure_agent.can.runner import run_vehicle_job


class J1939(unittest.TestCase):
    def test_id_fields(self):
        p = j1939.parse_id(0x0CF00400)  # EEC1 from SA 0, priority 3
        self.assertEqual((p["priority"], p["pgn"], p["sa"]), (3, 0xF004, 0))
        p = j1939.parse_id(0x18EAFFF9)  # Request, global, from tool 249
        self.assertEqual((p["pgn"], p["da"], p["sa"]), (0xEA00, 0xFF, 0xF9))

    def test_candump_round_trip(self):
        fr = [Frame(1.5, 0x18FEF100, True, bytes.fromhex("FF00200000FFFFFF")), Frame(1.6, 0x7DF, False, bytes.fromhex("020100")),
              Frame(1.7, 0x123, False, b"", rtr=True)]
        back = parse_candump(write_candump(fr))
        self.assertEqual([(f.id, f.ext, f.data, f.rtr) for f in back], [(f.id, f.ext, f.data, f.rtr) for f in fr])
        with self.assertRaises(ValueError):
            parse_candump("not a capture")


class Passive(unittest.TestCase):
    def test_insecure_ebus(self):
        o = analyze.analyze(simulate.ebus(30, insecure=True), 250000, True, "file")
        self.assertEqual(o["protocol"], "j1939")
        self.assertEqual(o["j1939"]["vin"], simulate.VIN_BUS)
        self.assertIn("MC-250", o["j1939"]["componentId"])
        self.assertEqual(o["j1939"]["conflicts"], [3])
        self.assertTrue(o["j1939"]["dm13Seen"])
        self.assertEqual(o["j1939"]["requestsFrom"], [0xF9])
        self.assertTrue(any(a["id"] == "0x0CF00400" for a in o["timingAnomalies"]))
        self.assertIn("EEC1 engine/motor speed", o["powertrainVisible"])

    def test_clean_ebus(self):
        o = analyze.analyze(simulate.ebus(30, insecure=False), 250000, True, "file")
        self.assertEqual(o["j1939"]["conflicts"], [])
        self.assertFalse(o["j1939"]["dm13Seen"])
        self.assertEqual(o["timingAnomalies"], [])

    def test_car_with_and_without_gateway(self):
        open_port = analyze.analyze(simulate.car(20), 500000, True, "socketcan")
        self.assertEqual(open_port["protocol"], "iso11898-11bit")
        self.assertEqual(open_port["nonDiagIds"], 6)
        self.assertEqual(open_port["diag"]["obdRequests"], 1)
        gated = analyze.analyze(simulate.car(20, gateway=True), 500000, True, "socketcan")
        self.assertEqual(gated["nonDiagIds"], 0)

    def test_empty_capture_refused(self):
        with self.assertRaises(ValueError):
            analyze.analyze([], 500000, True, "file")


class Active(unittest.TestCase):
    def test_car_reads(self):
        b = bus.MemoryBus(responder=simulate.car_ecu_responder())
        r = diag.run_active(b, "iso11898-11bit", log=lambda *_: None)
        self.assertEqual(r["obdVin"], simulate.VIN_CAR)
        self.assertEqual(r["udsVin"], {"0x7E8": simulate.VIN_CAR})
        self.assertEqual(r["obdResponders"], ["0x7E8"])

    def test_bus_reads(self):
        b = bus.MemoryBus(responder=simulate.bus_ecu_responder())
        r = diag.run_active(b, "j1939", log=lambda *_: None)
        self.assertEqual(r["j1939Vin"], simulate.VIN_BUS)

    def test_everything_sent_is_whitelisted(self):
        b = bus.MemoryBus(responder=simulate.car_ecu_responder())
        diag.run_active(b, "mixed", log=lambda *_: None)
        for can_id, ext, data in b.sent:
            self.assertTrue(any(can_id == w[0] and ext == w[1] and data.startswith(w[2]) for w in diag.WHITELIST), hex(can_id))

    def test_writes_are_refused(self):
        for cid, payload in [(0x7E0, b"\x02\x11\x01"), (0x7E0, b"\x02\x10\x03"), (0x7E0, b"\x02\x27\x01"), (0x7DF, b"\x01\x04"),
                             (0x18EAFFF9, b"\x00\xdf\x00"), (0x0CF00400, b"\x00")]:
            with self.assertRaises(diag.NotWhitelisted):
                diag.tx(bus.MemoryBus(), cid, cid > 0x7FF, payload, [])


class Runner(unittest.TestCase):
    def test_file_job(self):
        path = "/tmp/zsa-ebus.log"
        with open(path, "w") as f:
            f.write(write_candump(simulate.ebus(30)))
        job = {"productType": "vehicle_can", "scope": {"can": {"source": "file", "bitrate": 250000, "active": True, "captureListenOnly": True}}}
        o = run_vehicle_job(job, capture_file=path, log=lambda *_: None)
        self.assertTrue(o["listenOnly"])
        self.assertIsNone(o["active"])
        self.assertTrue(any("live interface" in e for e in o["errors"]))
        with open("/tmp/zsa-vehicle-observations.json", "w") as f:
            json.dump(o, f)

    def test_live_job_with_reads(self):
        frames = simulate.car(5)
        b = bus.MemoryBus(frames, responder=simulate.car_ecu_responder())
        job = {"productType": "vehicle_can", "scope": {"can": {"source": "socketcan", "iface": "can0", "bitrate": 500000, "seconds": 1, "active": True}}}
        o = run_vehicle_job(job, log=lambda *_: None, bus=b)
        self.assertEqual(o["active"]["obdVin"], simulate.VIN_CAR)


if __name__ == "__main__":
    unittest.main()
