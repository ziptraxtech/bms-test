import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluateVehicle, type VehicleInputs, type VehicleObservations } from "../src/lib/products/vehicle.ts";

// Observations produced by the real Python agent (agent/zipsure_agent/can) from simulated buses.
const load = (n: string): VehicleObservations => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), "utf8"));
const inputs = (o: Partial<VehicleInputs> = {}): VehicleInputs => ({
  assetId: "MA1ZB24E1RS000123", siteName: "Depot 3", oem: "ZB", model: "E12", tester: "QA", vehicleType: "bus_truck", accessPoint: "j1939_diag",
  defaultConfig: true,
  disclosure: { secoc: "yes", gateway: "unknown", diagWritesProtected: "yes", telematicsAuth: "yes", canDeviceListenOnlyHw: "yes", notes: "" }, ...o,
});
const byId = (r: { id: number; outcome: string }[]) => Object.fromEntries(r.map((x) => [x.id, x.outcome]));

test("insecure e-bus: address clash, injection timing, DM13 and a tool on the bus", () => {
  const ev = evaluateVehicle(load("vehicle-ebus-insecure"), inputs());
  const o = byId(ev.results);
  assert.equal(o[1], "pass"); // listen-only capture
  assert.equal(o[2], "warn"); // drivetrain visible at the J1939 connector
  assert.equal(o[4], "fail"); // address-claim conflict
  assert.equal(o[5], "warn"); // timing anomaly
  assert.equal(o[6], "warn"); // DM13
  assert.equal(o[7], "warn"); // diagnostic tool requests
  assert.equal(o[9], "pass"); // VIN matches
  assert.equal(ev.grade, "D");
});

test("clean e-bus with full disclosure only warns on drivetrain visibility", () => {
  const ev = evaluateVehicle(load("vehicle-ebus-clean"), inputs());
  const o = byId(ev.results);
  assert.deepEqual([o[4], o[5], o[6], o[7]], ["pass", "pass", "pass", "pass"]);
  assert.equal(ev.grade, "B");
});

test("VIN mismatch is a fail", () => {
  const o = byId(evaluateVehicle(load("vehicle-ebus-clean"), inputs({ assetId: "MA1ZB24E1RS999999" })).results);
  assert.equal(o[9], "fail");
});

test("car with an open OBD port fails gateway isolation; on-site reads confirm the VIN", () => {
  const ev = evaluateVehicle(load("vehicle-car-open"), inputs({ assetId: "MA3ZBCAR7RS004567", vehicleType: "car", accessPoint: "obd_port" }));
  const o = byId(ev.results);
  assert.equal(o[2], "fail");
  assert.equal(o[4], "na"); // J1939-only check
  assert.equal(o[9], "pass");
  assert.equal(ev.verdict, "UNFIT");
});

test("undisclosed SecOC and write protection warn; disclosed 'no' fails", () => {
  const d = { secoc: "unknown", gateway: "unknown", diagWritesProtected: "no", telematicsAuth: "unknown", canDeviceListenOnlyHw: "no", notes: "" } as const;
  const o = byId(evaluateVehicle(load("vehicle-ebus-clean"), inputs({ disclosure: d })).results);
  assert.equal(o[3], "warn");
  assert.equal(o[10], "fail");
  assert.equal(o[11], "fail");
});

test("a Zeflash capture point doesn't judge port isolation", () => {
  const o = byId(evaluateVehicle(load("vehicle-ebus-clean"), inputs({ accessPoint: "zeflash" })).results);
  assert.equal(o[2], "na");
});
