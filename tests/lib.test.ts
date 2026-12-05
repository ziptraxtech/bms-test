import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign, verify } from "node:crypto";
import { CMD, FrameAssembler, parseBasicInfo, parseCellVoltages } from "../src/lib/bms/jbd.ts";
import { evaluate, uniformity } from "../src/lib/bms/suite.ts";
import { SIM_PROFILES, simObservations } from "../src/lib/bms/simulator.ts";
import { assemble, decodeBin, encodePayload, sha256 } from "../src/lib/report/bin.ts";

const disclosure = { chipset: "", profiles: "", services: "", pairingMethod: "", commands: "" };

test("JBD frames match the documented byte sequences", () => {
  assert.deepEqual([...CMD.basicInfo], [0xdd, 0xa5, 0x03, 0x00, 0xff, 0xfd, 0x77]);
  assert.deepEqual([...CMD.cellVoltages], [0xdd, 0xa5, 0x04, 0x00, 0xff, 0xfc, 0x77]);
  assert.deepEqual([...CMD.factoryEnter], [0xdd, 0x5a, 0x00, 0x02, 0x56, 0x78, 0xff, 0x30, 0x77]);
  assert.deepEqual([...CMD.factoryExitNoSave], [0xdd, 0x5a, 0x01, 0x02, 0x00, 0x00, 0xff, 0xfd, 0x77]);
  assert.deepEqual([...CMD.mosBothOn], [0xdd, 0x5a, 0xe1, 0x02, 0x00, 0x00, 0xff, 0x1d, 0x77]);
});

test("frame assembler joins split notifications and parses basic info", () => {
  // 52.80 V, -1.50 A, 80.00 Ah left, 100.00 Ah nominal, 418 cycles, 2025-06-14, SoC 52, FET 3, 16 cells, 2 NTC
  const d = [0x14, 0xa0, 0xff, 0x6a, 0x1f, 0x40, 0x27, 0x10, 0x01, 0xa2, (25 << 1) | (6 >> 3), ((6 & 7) << 5) | 14,
    0, 0, 0, 0, 0, 0, 0x10, 52, 3, 16, 2, 0x0c, 0x3d, 0x0c, 0x55];
  // BMS response: DD <cmd> <status> <len> <data…> <chk hi> <chk lo> 77
  const f = Uint8Array.from([0xdd, 0x03, 0x00, d.length, ...d, 0x00, 0x00, 0x77]);
  const asm = new FrameAssembler();
  assert.equal(asm.push(f.slice(0, 10)), null);
  const r = asm.push(f.slice(10));
  assert.ok(r);
  assert.equal(r!.status, 0);
  const b = parseBasicInfo(r!.data);
  assert.equal(b.packVoltage, 52.8);
  assert.equal(b.current, -1.5);
  assert.equal(b.cycles, 418);
  assert.equal(b.manufactureDate, "2025-06-14");
  assert.equal(b.soc, 52);
  assert.deepEqual(b.temps, [40.2, 42.6]);
  assert.deepEqual(parseCellVoltages(Uint8Array.from([0x0c, 0xe0, 0x0c, 0xe4])), [3.296, 3.3]);
});

test("simulated packs grade as expected", () => {
  const g = Object.fromEntries(SIM_PROFILES.map((p) => [p.id, evaluate(simObservations(p, { defaultConfig: true, disclosure }))]));
  assert.equal(g.open.grade, "D");
  assert.equal(g.open.verdict, "UNFIT");
  assert.equal(g.partial.grade, "D"); // config mode open is safety-critical
  assert.equal(g.hardened.grade, "B"); // warns only on missing disclosure
  const full = { chipset: "nRF52832", profiles: "BLE", services: "FF00", pairingMethod: "LESC passkey", commands: "read only" };
  const h = evaluate(simObservations(SIM_PROFILES[2], { defaultConfig: true, disclosure: full }));
  assert.equal(h.grade, "A");
  assert.equal(h.verdict, "FIT");
});

test("uniformity flags the old cell", () => {
  const u = uniformity([3.3, 3.301, 3.299, 3.229]);
  assert.equal(u.label, "Likely mixed");
  assert.deepEqual(u.outliers, [false, false, false, true]);
});

test("ZSR2 round trip, tamper detection and Ed25519 signature", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const payload = encodePayload({
    id: "ZSABCDEFGHJK", productType: "bms", assetId: "IN0ZB24L1EV0000001234", bpan: "IN0ZB24L1EV0000001234", category: "L", verdict: "UNFIT", grade: "D", issuedAt: 1764600000000,
    packVoltage: 52.7, current: -0.42, soc: 52, cycles: 418, cells: [3.296, 3.225], temps: [31.2, -4.5],
    tests: [{ id: 1, outcome: "warn" }, { id: 2, outcome: "fail" }], uniformity: 62, simulated: true,
    oem: "Zipbolt", bmsModel: "JBD", tester: "Lab ₹", keyId: "zs-2026-01",
  });
  const hash = await sha256(payload);
  const signed = new Uint8Array([...payload, ...hash]);
  const sig = new Uint8Array(sign(null, signed, privateKey));
  const bin = assemble(payload, hash, sig);
  const d = await decodeBin(bin);
  assert.equal(d.hashOk, true);
  assert.equal(d.bpan, "IN0ZB24L1EV0000001234");
  assert.equal(d.verdict, "UNFIT");
  assert.deepEqual(d.temps, [31.2, -4.5]);
  assert.equal(d.tester, "Lab ₹");
  assert.equal(d.keyId, "zs-2026-01");
  assert.equal(d.version, 3);
  assert.equal(d.productType, "bms");
  assert.equal(d.assetId, "IN0ZB24L1EV0000001234");
  assert.ok(verify(null, d.signed, publicKey, d.signature));
  const bad = bin.slice(); bad[12] ^= 1;
  const t = await decodeBin(bad);
  assert.equal(t.hashOk, false);
  assert.equal(verify(null, t.signed, publicKey, t.signature), false);
});
