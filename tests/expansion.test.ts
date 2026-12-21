import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluateIot, type IotEvidence, type IotInputs } from "../src/lib/products/iot.ts";
import { evaluatePlant, type PlantInputs, type PlantObservations } from "../src/lib/products/plant.ts";
import { evaluateCrossCheck, parseOcpp, parseZeflash, sampleSession } from "../src/lib/products/crosscheck.ts";
import { evaluateCharger } from "../src/lib/products/charger.ts";
import { MAPPINGS } from "../src/lib/standards.ts";
import { PRODUCTS } from "../src/lib/products/index.ts";
import { PRODUCT_CODES, decodeBin, encodePayload, assemble, sha256 } from "../src/lib/report/bin.ts";
import type { SiteObservations } from "../src/lib/products/site.ts";

const fx = (f: string) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8"));
const byId = (r: { id: number; outcome: string }[]) => Object.fromEntries(r.map((x) => [x.id, x.outcome]));
const full = { chipset: "ESP32", profiles: "Wi-Fi", services: "HTTPS 443", pairingMethod: "per-unit password", commands: "none" };

/* ---------- connected devices ---------- */
const lab: SiteObservations = fx("lab-site.json");
const good: IotEvidence = { uniquePassword: "yes", cloudTls: "yes", signedOta: "yes", firmwareVersion: "2.4.17", advisories: "none",
  vdpUrl: "https://example.com/security", supportUntil: "2031-12-31", readingsPlausible: "yes", perDeviceCert: "yes", privateApn: "yes", secureBoot: "yes" };
const iot = (o: Partial<IotInputs> = {}, ev: Partial<IotEvidence> = {}): IotInputs => ({
  assetId: "WL-1", siteName: "Lab", oem: "X", model: "Y", tester: "QA", disclosure: full, defaultConfig: true, assetSsid: "", assetBleName: "",
  deviceCategory: "solar_dongle", connectivity: { wifi: true, lan: false, ble: false, cellular: false }, evidence: { ...good, ...ev }, ...o,
});

test("an open Wi-Fi dongle fails login and local-command checks", () => {
  const ev = evaluateIot(lab, iot());
  const o = byId(ev.results);
  assert.equal(o[2], "fail"); // web page with no login on the open lab device
  assert.equal(o[3], "fail"); // Telnet
  assert.equal(o[5], "fail"); // Modbus read / anonymous MQTT
  assert.equal(o[11], "na"); // no SIM
  assert.equal(ev.grade, "D");
});

test("a SIM-only Zeflash unit with full evidence passes; missing evidence only warns", () => {
  const air: SiteObservations = { ...lab, hosts: [], targets: [], scope: "" };
  const cell = { deviceCategory: "telematics" as const, connectivity: { wifi: false, lan: false, ble: false, cellular: true } };
  const ok = evaluateIot(air, iot(cell));
  assert.equal(byId(ok.results)[3], "na");
  assert.equal(byId(ok.results)[11], "pass");
  assert.notEqual(ok.grade, "D");
  const unknown = evaluateIot(air, iot(cell, { perDeviceCert: "unknown", privateApn: "unknown", secureBoot: "unknown" }));
  assert.equal(byId(unknown.results)[12], "warn");
  const shared = evaluateIot(air, iot(cell, { perDeviceCert: "no" }));
  assert.equal(byId(shared.results)[11], "fail");
});

test("support period in the past fails; published advisories fail", () => {
  const ev = evaluateIot(lab, iot({}, { supportUntil: "2020-01-01", advisories: "found" }), new Date("2026-12-21"));
  const o = byId(ev.results);
  assert.equal(o[9], "fail");
  assert.equal(o[8], "fail");
});

/* ---------- grid plant ---------- */
const plantIn = (o: Partial<PlantInputs> = {}): PlantInputs => ({
  assetId: "RJ-BESS-250", siteName: "Bhadla", oem: "", model: "", tester: "QA", plantType: "bess", capacityMw: 250,
  authorisedMasters: ["10.10.0.5"], knownAssets: [], governance: { ciso: "yes", incidentReporting: "yes", vendorEvidence: "yes" }, ...o,
});

test("insecure plant: rogue Modbus writes and internet traffic are safety-critical fails", () => {
  const obs: PlantObservations = fx("plant-insecure.json");
  const ev = evaluatePlant(obs, plantIn());
  const o = byId(ev.results);
  assert.equal(o[1], "pass"); // passive, nothing sent
  assert.equal(o[2], "fail"); // 10.10.0.77 wrote registers
  assert.equal(o[6], "fail"); // 52.66.10.20
  assert.equal(o[7], "fail"); // Telnet
  assert.equal(o[8], "warn"); // AnyDesk
  assert.equal(o[9], "warn"); // IEC 104 reset process
  assert.equal(ev.grade, "D");
});

test("secure plant (IEC 62351 TLS, authorized masters only) passes", () => {
  const obs: PlantObservations = fx("plant-secure.json");
  const ev = evaluatePlant(obs, plantIn({ knownAssets: ["10.10.0.5", "10.10.0.20", "10.10.0.30"] }));
  const o = byId(ev.results);
  assert.equal(o[4], "pass");
  assert.equal(o[5], "pass");
  assert.equal(ev.grade, "A");
});

test("a capture where the agent transmitted fails the passive check", () => {
  const obs: PlantObservations = { ...fx("plant-secure.json"), sentPackets: 3 };
  assert.equal(byId(evaluatePlant(obs, plantIn()).results)[1], "fail");
});

/* ---------- two-channel cross-check ---------- */
test("honest sample session agrees on every channel", () => {
  const s = sampleSession(false);
  const { evaluation, summary } = evaluateCrossCheck(parseOcpp(s.ocpp), parseZeflash(s.zeflash));
  assert.equal(evaluation.grade, "A", JSON.stringify(evaluation.results));
  assert.ok(summary.diffs.energy! < 0.02);
});

test("tampered sample session: under-reported energy and a register rollback", () => {
  const s = sampleSession(true);
  const { evaluation, summary } = evaluateCrossCheck(parseOcpp(s.ocpp), parseZeflash(s.zeflash));
  const o = byId(evaluation.results);
  assert.equal(o[3], "fail");
  assert.equal(o[7], "fail");
  assert.equal(summary.rollbacks, 1);
  assert.equal(evaluation.grade, "D");
});

test("parses OCPP 2.0.1 numbers with kWh and multipliers, and Zeflash kWh columns", () => {
  const ocpp = JSON.stringify({ meterValue: [
    { timestamp: "2026-12-01T09:00:00Z", sampledValue: [{ value: 1.5, measurand: "Energy.Active.Import.Register", unitOfMeasure: { unit: "kWh" } }] },
    { timestamp: "2026-12-01T09:10:00Z", sampledValue: [{ value: 25, measurand: "Energy.Active.Import.Register", unitOfMeasure: { unit: "Wh", multiplier: 2 } }] },
  ] });
  const p = parseOcpp(ocpp);
  assert.deepEqual(p.map((x) => x.energyWh), [1500, 2500]);
  const z = parseZeflash("Timestamp,Energy (kWh)\n1764579600,1.5\n1764580200,2.5");
  assert.deepEqual(z.map((x) => x.energyWh), [1500, 2500]);
});

/* ---------- charger CMS checks, registry, report format ---------- */
test("charger: any CMS user can reset or reconfigure → safety-critical fail", () => {
  const inputs = { assetId: "C1", siteName: "S", oem: "", model: "", tester: "", disclosure: full, defaultConfig: true, assetSsid: "", assetBleName: "",
    ocpp: { transport: "wss" as const, securityProfile: 3 as const, remoteCommandAuth: "no" as const, signedFirmware: "yes" as const } };
  const ev = evaluateCharger({ ...lab, hosts: [] }, inputs);
  assert.equal(byId(ev.results)[11], "fail");
  assert.equal(byId(ev.results)[12], "pass");
  assert.equal(ev.grade, "D");
});

test("every product has a standards mapping for every check", () => {
  for (const p of PRODUCTS) for (const t of p.tests) assert.ok(MAPPINGS[p.id][t.id], `${p.id} check ${t.id} has no mapping`);
});

test("new product types round-trip through the signed report format", async () => {
  for (const productType of ["iot_device", "grid_plant", "charger_crosscheck"] as const) {
    const payload = encodePayload({ id: "ZS-TEST00001", productType, assetId: "A-1", bpan: "", category: "-", verdict: "FIT", grade: "A", issuedAt: Date.now(),
      packVoltage: 0, current: 0, soc: null, cycles: 0, cells: [], temps: [], tests: [{ id: 1, outcome: "pass" }], uniformity: null, simulated: true,
      oem: "", bmsModel: "", tester: "QA", keyId: "k" });
    const d = await decodeBin(assemble(payload, await sha256(payload), new Uint8Array(64)));
    assert.equal(d.productType, productType);
    assert.equal(d.hashOk, true);
  }
  assert.equal(PRODUCT_CODES.indexOf("vehicle_can"), 3, "existing codes keep their numbers");
});
