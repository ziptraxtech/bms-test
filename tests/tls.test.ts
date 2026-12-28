import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluateIot, endOfLifeServers, type IotInputs } from "../src/lib/products/iot.ts";
import { tlsCheck, type SiteHost, type SiteObservations, type TlsProbe } from "../src/lib/products/site.ts";

// Shaped on a real home router: an old Boa web server whose port 80 redirects to HTTPS, and TLS on 443 / 8883 that
// refuses a modern client. Before agent 0.1.1 such probes only carried an "error", and the TLS checks passed anyway.
const lab: SiteObservations = JSON.parse(readFileSync(new URL("./fixtures/lab-site.json", import.meta.url), "utf8"));
const refused = "[SSL: SSLV3_ALERT_HANDSHAKE_FAILURE] sslv3 alert handshake failure (_ssl.c:1000)";

const router = (tls: TlsProbe[], mqttRefused = false): SiteHost => ({
  ip: "192.168.1.1", isTarget: true,
  openPorts: [{ port: 80, service: "http" }, { port: 443, service: "https" }, { port: 8883, service: "mqtts" }],
  http: [
    { port: 80, tls: false, status: 302, title: "302 Moved Temporarily", server: "Boa/0.94.13", loginForm: false, basicAuth: false, redirectsToHttps: true },
    { port: 443, tls: true, status: null, loginForm: false, basicAuth: false, redirectsToHttps: false, error: refused },
  ],
  tls, modbus: null,
  mqtt: [{ port: 8883, tls: true, anonymousAccepted: false, ...(mqttRefused ? { handshakeRefused: true } : {}) }],
});
const obs = (h: SiteHost): SiteObservations => ({ ...lab, hosts: [h], targets: [h.ip], scope: "192.168.1.0/24" });
const inputs: IotInputs = {
  assetId: "HOME-ROUTER-01", siteName: "Home", oem: "", model: "", tester: "", disclosure: { chipset: "", profiles: "", services: "", pairingMethod: "", commands: "" },
  defaultConfig: true, assetSsid: "", assetBleName: "", deviceCategory: "gateway", connectivity: { wifi: true, lan: true, ble: false, cellular: false },
  evidence: { uniquePassword: "unknown", cloudTls: "unknown", signedOta: "unknown", firmwareVersion: "", advisories: "not_checked", vdpUrl: "",
    supportUntil: "", readingsPlausible: "not_checked", perDeviceCert: "unknown", privateApn: "unknown", secureBoot: "unknown" },
};
const result = (o: SiteObservations, id: number) => evaluateIot(o, inputs).results.find((r) => r.id === id)!;

test("TLS the agent could not inspect never passes (old agent data)", () => {
  const h = router([{ port: 443, error: refused }, { port: 8883, error: refused }]);
  assert.equal(tlsCheck(7, [h]).outcome, "warn");
  assert.match(tlsCheck(7, [h]).note, /could not be checked/);
  const c4 = result(obs(h), 4);
  assert.equal(c4.outcome, "warn");
  assert.match(c4.note, /could not be inspected/);
});

test("a device that only speaks old ciphers fails the TLS checks", () => {
  const h = router([
    { port: 443, version: "TLSv1.2", cipher: "AES128-SHA", modernRefused: true, legacyAccepted: false, selfSigned: true },
    { port: 8883, error: refused, handshakeRefused: true },
  ], true);
  assert.equal(tlsCheck(7, [h]).outcome, "fail");
  assert.match(tlsCheck(7, [h]).note, /outdated ciphers accepted on 192\.168\.1\.1:443/);
  assert.equal(result(obs(h), 4).outcome, "warn");
  assert.equal(result(obs(h), 6).outcome, "fail");
});

test("modern TLS still passes", () => {
  const h = router([{ port: 443, version: "TLSv1.3", cipher: "TLS_AES_256_GCM_SHA384", selfSigned: false, certExpired: false, legacyAccepted: false }]);
  h.mqtt = [];
  h.openPorts = h.openPorts.filter((p) => p.port !== 8883);
  assert.equal(tlsCheck(7, [h]).outcome, "pass");
  assert.equal(result(obs(h), 4).outcome, "pass");
});

test("a redirect is not reported as a login page", () => {
  const h = router([{ port: 443, error: refused }]);
  assert.match(result(obs(h), 2).note, /login could not be seen/);
});

test("end-of-life web servers are flagged by their banner", () => {
  const h = router([{ port: 443, error: refused }]);
  const c8 = result(obs(h), 8);
  assert.equal(c8.outcome, "warn");
  assert.match(c8.note, /Boa\/0\.94\.13 on 192\.168\.1\.1 port 80/);
  const banner = (server: string) => endOfLifeServers([{ ...h, http: [{ ...h.http[0], server }] }]).length;
  assert.equal(banner("RomPager/4.07 UPnP/1.0"), 1);
  assert.equal(banner("RomPager/4.34"), 0);
  assert.equal(banner("RomPager/4.51"), 0);
  assert.equal(banner("nginx/1.25.3"), 0);
});

test("a login drawn by JavaScript warns instead of failing as an open page", () => {
  const h = router([{ port: 443, version: "TLSv1.2", cipher: "AES256-GCM-SHA384", modernRefused: true, legacyAccepted: true, selfSigned: true }]);
  h.http[1] = { port: 443, tls: true, status: 200, server: "Boa/0.94.13", loginForm: false, basicAuth: false, redirectsToHttps: false, legacyTlsOnly: true, loginHint: true };
  assert.equal(result(obs(h), 2).outcome, "warn");
  assert.match(result(obs(h), 2).note, /JavaScript/);
  assert.equal(result(obs(h), 5).outcome, "warn");
  const open = { ...h, http: [{ ...h.http[1], loginHint: false }] };
  assert.equal(result(obs(open), 2).outcome, "fail");
  assert.equal(result(obs(open), 5).outcome, "fail");
});
