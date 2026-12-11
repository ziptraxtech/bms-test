import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRODUCTS } from "../src/lib/products/index.ts";
import { MAPPINGS, STANDARDS } from "../src/lib/standards.ts";
import { AUDIT_PRICE, FREE_CHECKS, FREE_TRIAL_TESTS, auditPrice, chargeDecision } from "../src/lib/plans.ts";
import { isAdminEmail, normalizePhone, profileComplete } from "../src/lib/profile.ts";
import { buildAudit, buildPortfolio, severityOf, type AuditInput } from "../src/lib/audit.ts";
import { evaluateVehicle } from "../src/lib/products/vehicle.ts";
import { evaluateCharger } from "../src/lib/products/charger.ts";

test("every check of every product maps to at least one standard and has a remediation", () => {
  for (const p of PRODUCTS) {
    for (const t of p.tests) {
      const m = MAPPINGS[p.id][t.id];
      assert.ok(m, `${p.id} check ${t.id} has no mapping`);
      assert.ok(m.refs.length > 0, `${p.id} check ${t.id} has no standard`);
      assert.ok(m.remediation.length > 10, `${p.id} check ${t.id} has no remediation`);
      for (const r of m.refs) assert.ok(STANDARDS.some((s) => s.id === r.std), `unknown standard ${r.std}`);
    }
    assert.equal(Object.keys(MAPPINGS[p.id]).length, p.tests.length, `${p.id}: mapping count differs from checks`);
  }
});

test("severity follows outcome and safety-criticality", () => {
  assert.equal(severityOf("fail", true), "Critical");
  assert.equal(severityOf("fail", false), "High");
  assert.equal(severityOf("warn", true), "Medium");
  assert.equal(severityOf("na", false), "Info");
  assert.equal(severityOf("pass", true), "Pass");
});

const fixture = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), "utf8"));
const base = { siteName: "Depot 3", oem: "ZB", bmsModel: "E12", simulated: true, createdAt: "2026-12-08T10:00:00Z", tester: "QA", sha256: "ab", keyId: "zs" };

test("audit of the insecure e-bus: critical risk, priorities first, standards coverage", () => {
  const ev = evaluateVehicle(fixture("vehicle-ebus-insecure"), {
    assetId: "MA1ZB24E1RS000123", siteName: "Depot 3", oem: "ZB", model: "E12", tester: "QA", vehicleType: "bus_truck", accessPoint: "j1939_diag",
    defaultConfig: true, disclosure: { secoc: "no", gateway: "unknown", diagWritesProtected: "unknown", telematicsAuth: "yes", canDeviceListenOnlyHw: "yes", notes: "" },
  });
  const a = buildAudit({ ...base, id: "ZSAAAAAAAAAA", productType: "vehicle_can", assetId: "MA1ZB24E1RS000123", verdict: ev.verdict, grade: ev.grade, tests: ev.results });
  assert.equal(a.risk, "Critical");
  assert.equal(a.priorities[0].severity, "Critical");
  assert.ok(a.coverage.some((c) => c.standard.id === "J1939" && c.gaps > 0));
  assert.match(a.summary, /critical/);
  assert.ok(a.findings.every((f) => (f.outcome === "pass") === (f.remediation === "")));
});

test("portfolio keeps the latest report per asset and ranks recurring issues", () => {
  const lab = fixture("lab-site");
  const inputs = { assetId: "C1", siteName: "Hub", oem: "", model: "", tester: "", disclosure: { chipset: "", profiles: "", services: "", pairingMethod: "", commands: "" },
    defaultConfig: true, assetSsid: "", assetBleName: "", ocpp: { transport: "wss", securityProfile: 3 } } as const;
  const open = evaluateCharger(lab, { ...inputs });
  const mk = (id: string, asset: string, when: string, ev = open): AuditInput =>
    ({ ...base, id, productType: "ev_charger", assetId: asset, createdAt: when, verdict: ev.verdict, grade: ev.grade, tests: ev.results });
  const p = buildPortfolio([mk("ZS1", "C1", "2026-11-01"), mk("ZS2", "C1", "2026-12-01"), mk("ZS3", "C2", "2026-12-02")]);
  assert.equal(p.assets.length, 2);
  assert.equal(p.assets.find((a) => a.report.assetId === "C1")!.report.id, "ZS2");
  assert.equal(p.critical, 2);
  assert.equal(p.topIssues[0].severity, "Critical");
  assert.equal(p.topIssues[0].assets, 2);
  assert.ok(p.coverage.some((c) => c.standard.id === "OCPP"));
});

import { renewalWindow, YEAR_MS, ANNUAL_PLANS } from "../src/lib/plans.ts";
test("annual renewals bought early extend from the current end date", () => {
  const now = new Date("2026-12-08T00:00:00Z");
  const fresh = renewalWindow(now, null);
  assert.equal(+fresh.startsAt, +now);
  assert.equal(+fresh.endsAt - +fresh.startsAt, YEAR_MS);
  const end = new Date("2027-03-01T00:00:00Z");
  const early = renewalWindow(now, end);
  assert.equal(+early.startsAt, +end);
  const lapsed = renewalWindow(now, new Date("2026-01-01T00:00:00Z"));
  assert.equal(+lapsed.startsAt, +now);
  assert.ok(ANNUAL_PLANS.every((p) => p.segment === "b2b") && ANNUAL_PLANS.some((p) => p.portfolio), "annual plans are business-only");
});

test("free trial: one wireless test per account, once; credits first; vehicle CAN is paid", () => {
  const base = { role: "USER", simulated: false, credits: 0, freeUsed: 0 };
  assert.equal(FREE_TRIAL_TESTS, 1);
  for (const productType of ["bms", "ev_charger", "bess_ems"]) assert.deepEqual(chargeDecision({ ...base, productType }), { charge: false, tier: "free" });
  const can = chargeDecision({ ...base, productType: "vehicle_can" });
  assert.ok("error" in can && /paid/.test(can.error), "vehicle CAN is not wireless, so never free");
  const used = chargeDecision({ ...base, productType: "bms", freeUsed: 1 });
  assert.ok("error" in used && /used your free wireless test/.test(used.error), "the free test is one-time, never renewed");
  assert.deepEqual(chargeDecision({ ...base, productType: "bms", credits: 3 }), { charge: true, tier: "full" }, "credits give a full report");
  assert.deepEqual(chargeDecision({ ...base, productType: "vehicle_can", credits: 1 }), { charge: true, tier: "full" });
  assert.deepEqual(chargeDecision({ ...base, productType: "vehicle_can", simulated: true }), { charge: false, tier: "full" });
  assert.deepEqual(chargeDecision({ ...base, role: "ADMIN", productType: "vehicle_can", freeUsed: 9 }), { charge: false, tier: "full" });
  assert.ok(auditPrice("individual") < auditPrice("business"));
  assert.equal(auditPrice(undefined), AUDIT_PRICE.individual);
});

test("the free report shows only wireless checks, and they exist in each product", () => {
  for (const [pid, ids] of Object.entries(FREE_CHECKS)) {
    const prod = PRODUCTS.find((p) => p.id === pid)!;
    assert.ok(prod && ids.length && ids.length < prod.tests.length, pid);
    for (const id of ids) assert.ok(prod.tests.some((t) => t.id === id), `${pid} C${id}`);
  }
  assert.ok(!("vehicle_can" in FREE_CHECKS));
});

test("profile: email sign-in plus mobile number and EV brand/model are required, even for the free test", () => {
  const ok = { phone: "+919876543210", evBrand: "Ather", evModel: "450X", onboardedAt: new Date() };
  assert.ok(profileComplete(ok));
  assert.ok(!profileComplete({ ...ok, phone: null }));
  assert.ok(!profileComplete({ ...ok, evBrand: " " }));
  assert.ok(!profileComplete({ ...ok, evModel: null }));
  assert.ok(!profileComplete({ ...ok, onboardedAt: null }));
  assert.ok(!profileComplete(null));
  const blocked = chargeDecision({ role: "USER", productType: "bms", simulated: false, freeUsed: 0, credits: 0, profileComplete: false });
  assert.ok("error" in blocked && /mobile number/.test(blocked.error));
  assert.deepEqual(chargeDecision({ role: "USER", productType: "bms", simulated: false, freeUsed: 0, credits: 0, profileComplete: true }), { charge: false, tier: "free" });
});

test("mobile numbers normalise to E.164; admins come from ADMIN_EMAILS", () => {
  for (const raw of ["9876543210", "98765 43210", "+91 98765-43210", "09876543210", "919876543210"]) assert.equal(normalizePhone(raw), "+919876543210", raw);
  for (const bad of ["12345", "5876543210", "+91 12345 67890", "abc"]) assert.equal(normalizePhone(bad), null, bad);
  assert.equal(normalizePhone("+14155550123"), "+14155550123");
  assert.ok(isAdminEmail("Admin@ZipsureAI.com", " admin@zipsureai.com, ops@zipsureai.com"));
  assert.ok(!isAdminEmail("someone@gmail.com", "admin@zipsureai.com"));
  assert.ok(!isAdminEmail("x@y.com", ""));
});
