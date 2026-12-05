import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluateCharger } from "../src/lib/products/charger.ts";
import { evaluateBess } from "../src/lib/products/bess.ts";
import { scopeError } from "../src/lib/products/scope.ts";
import type { SiteInputs, SiteObservations } from "../src/lib/products/site.ts";

// Observations recorded by the real Python agent against its lab devices (agent/zipsure_agent/lab.py).
const lab: SiteObservations = JSON.parse(readFileSync(new URL("./fixtures/lab-site.json", import.meta.url), "utf8"));
const full = { chipset: "ESP32", profiles: "Wi-Fi", services: "HTTPS 443", pairingMethod: "WPA2 + app login", commands: "none on LAN" };
const inputs = (o: Partial<SiteInputs> = {}): SiteInputs => ({
  assetId: "ZB-DC60-0042", siteName: "Lab", oem: "Zipbolt", model: "DC60", tester: "QA", disclosure: full, defaultConfig: true,
  assetSsid: "", assetBleName: "", ocpp: { transport: "wss", securityProfile: 3 }, ...o,
});
const byId = (r: { id: number; outcome: string }[]) => Object.fromEntries(r.map((x) => [x.id, x.outcome]));

test("open lab charger fails the safety-critical checks", () => {
  const ev = evaluateCharger(lab, inputs());
  const o = byId(ev.results);
  assert.equal(o[2], "fail"); // Telnet
  assert.equal(o[3], "fail"); // web admin with no login
  assert.equal(o[5], "fail"); // Modbus read
  assert.equal(o[6], "fail"); // anonymous MQTT
  assert.equal(o[8], "pass"); // OCPP profile 3
  assert.equal(o[9], "warn"); // 4 open ports
  assert.equal(ev.grade, "D");
  assert.equal(ev.verdict, "UNFIT");
});

test("hardened lab charger only warns on its self-signed certificate", () => {
  const hard = { ...lab, targets: ["127.0.0.3"], hosts: lab.hosts.map((h) => ({ ...h, isTarget: h.ip === "127.0.0.3" })) };
  const ev = evaluateCharger(hard, inputs());
  const o = byId(ev.results);
  assert.equal(o[3], "pass");
  assert.equal(o[7], "warn");
  assert.equal(ev.grade, "B");
});

test("OCPP over ws:// is a safety-critical fail", () => {
  const hard = { ...lab, hosts: lab.hosts.map((h) => ({ ...h, isTarget: h.ip === "127.0.0.3" })) };
  const ev = evaluateCharger(hard, inputs({ ocpp: { transport: "ws", securityProfile: 1 } }));
  assert.equal(byId(ev.results)[8], "fail");
  assert.equal(ev.grade, "D");
});

test("open commissioning hotspot fails C1", () => {
  const o = { ...lab, wifi: { supported: true, networks: [{ ssid: "ZB-Charger-Setup", security: "open" }, { ssid: "SiteNet", security: "WPA2" }] } };
  assert.equal(byId(evaluateCharger(o, inputs({ assetSsid: "ZB-Charger-Setup" })).results)[1], "fail");
});

test("unreachable charger turns network checks into not-tested", () => {
  const none = { ...lab, hosts: [] };
  const o = byId(evaluateCharger(none, inputs()).results);
  assert.equal(o[3], "na");
  assert.equal(o[9], "na");
});

test("BESS: Modbus visible from the IT network fails; from the OT network warns", () => {
  const it = byId(evaluateBess(lab, inputs({ testerNetwork: "it_or_guest" })).results);
  assert.equal(it[2], "fail");
  assert.equal(it[3], "fail");
  const ot = evaluateBess(lab, inputs({ testerNetwork: "ot" }));
  assert.equal(byId(ot.results)[2], "warn");
  assert.equal(ot.grade, "D"); // the Modbus read itself is still safety-critical
});

test("scope rules match the agent's", () => {
  assert.equal(scopeError("192.168.1.0/24"), null);
  assert.equal(scopeError("10.0.0.5, 172.16.3.9"), null);
  assert.ok(scopeError("8.8.8.8"));
  assert.ok(scopeError("192.168.0.0/16"));
  assert.ok(scopeError("127.0.0.1"));
});
