// The Zipsure wireless-BMS test suite, aligned to the test items of AIS-156
// Amendment 5, Clause 6.12 (wireless BMS interfaces, L category).
// Pass/fail criteria below are Zipsure's own: the published criteria were not available.
import type { Evaluation, Grade, Observations, TestResult, Uniformity, VerdictName } from "./types.ts";

export interface TestDef {
  id: number;
  title: string;
  description: string;
  group: "Access" | "Command" | "Firmware" | "Conditions" | "Integrity";
  safetyCritical?: boolean;
}

export const TESTS: TestDef[] = [
  { id: 1, group: "Access", title: "Discovery by an unauthorised device", description: "Is the BMS visible to an unpaired phone, and under a factory default name?" },
  { id: 2, group: "Access", title: "Connection without authorization", description: "Can an unpaired phone open a connection with no PIN or passkey?" },
  { id: 3, group: "Access", title: "Live data read without authorization", description: "Are voltage, current, temperature and SoC readable by the unauthorised app?" },
  { id: 4, group: "Command", title: "Configuration and threshold access", description: "Is factory (parameter) mode accepted? The probe closes it again without saving.", safetyCritical: true },
  { id: 5, group: "Command", title: "Charge / discharge and contactor command", description: "Is a MOSFET control command accepted? Only the current state is re-sent.", safetyCritical: true },
  { id: 6, group: "Command", title: "Cell balancing and fault reset", description: "Disclosed balancing or fault-reset commands. Verified on the bench, not probed." },
  { id: 7, group: "Firmware", title: "Firmware read / write / OTA over wireless", description: "Is a DFU or OTA service exposed over the wireless link?", safetyCritical: true },
  { id: 8, group: "Conditions", title: "Test condition: SoC 40–60%", description: "Clause 6.12 conditions the pack to 40–60% state of charge." },
  { id: 9, group: "Conditions", title: "Test condition: default configuration", description: "Tested as delivered, without test-specific hardening." },
  { id: 10, group: "Conditions", title: "Manufacturer disclosure complete", description: "Chipset, profiles, services, pairing method and command list recorded." },
  { id: 11, group: "Integrity", title: "Data plausibility", description: "Cell voltages add up to pack voltage; temperatures within physical limits." },
];

export const SAFETY_CRITICAL = TESTS.filter((t) => t.safetyCritical).map((t) => t.id);

const DEFAULT_NAME = /xiaoxiang|jbd|daly|^bms|obd|hc-0\d|jdy|ble[-_ ]?bms|smart ?bms/i;

export function uniformity(cells: number[] | undefined | null): Uniformity {
  if (!cells || cells.length < 2) return { score: null, spreadMv: null, label: null, outliers: [] };
  const max = Math.max(...cells);
  const min = Math.min(...cells);
  const spread = (max - min) * 1000;
  const sorted = [...cells].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  // Heuristic from the Zipsure brief: new packs usually sit under ~20 mV at rest.
  const score = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, spread - 10) * 1.5)));
  return {
    score,
    spreadMv: Math.round(spread),
    label: spread <= 20 ? "Consistent" : spread <= 50 ? "Suspect" : "Likely mixed",
    outliers: cells.map((c) => Math.abs(c - median) * 1000 > 15),
  };
}

export function evaluate(o: Observations): Evaluation {
  const r: TestResult[] = [];
  const add = (id: number, outcome: TestResult["outcome"], note: string) => r.push({ id, outcome, note });
  const t = o.telemetry;

  const defaultName = DEFAULT_NAME.test(o.deviceName || "");
  add(1, defaultName ? "warn" : "pass",
    `Advertised as "${o.deviceName || "unnamed"}" to an unpaired device` + (defaultName ? "; this looks like a factory default name." : "."));

  add(2, o.connectedWithoutPairing ? "fail" : "pass",
    o.connectedWithoutPairing ? "Connected with no PIN, passkey or bonding." : "Connection required pairing; the unauthorised app was refused.");

  add(3, o.dataReadWithoutAuth ? "fail" : "pass",
    o.dataReadWithoutAuth && t
      ? `Read ${t.packVoltage} V, ${t.current} A, SoC ${t.soc ?? "?"}% and ${t.temps.length} temperatures without authorization.`
      : o.dataChannelError ? `Data channel refused: ${o.dataChannelError}` : "No battery data returned to the unauthorised app.");

  add(4, o.configModeAccepted === null ? "na" : o.configModeAccepted ? "fail" : "pass",
    o.configModeAccepted === null ? "No configuration channel found for this BMS protocol."
      : o.configModeAccepted ? "Factory/parameter mode accepted with no credential. Closed again without saving."
      : "Factory/parameter mode refused.");

  add(5, o.mosCommandAccepted === null ? "na" : o.mosCommandAccepted ? "fail" : "pass",
    o.mosCommandAccepted === null ? (o.mosSkippedReason || "No command channel found.")
      : o.mosCommandAccepted ? "Charge/discharge MOSFET command accepted (state left unchanged)." : "MOSFET command refused.");

  const disclosesRisky = /balanc|fault|reset/i.test(o.disclosure.commands);
  add(6, disclosesRisky ? "warn" : "na",
    disclosesRisky ? "The disclosure lists balancing or fault-reset commands over the link. Verify on the bench and record the outcome."
      : "Not probed. Check the disclosed command list on the bench.");

  add(7, o.dfuServiceExposed ? "fail" : "pass",
    o.dfuServiceExposed ? "A firmware update (DFU/OTA) service is exposed over the wireless link." : "No known DFU/OTA service exposed.");

  if (t && t.soc !== null && t.soc !== undefined) {
    const ok = t.soc >= 40 && t.soc <= 60;
    add(8, ok ? "pass" : "warn", `Pack at ${t.soc}% SoC` + (ok ? "." : "; condition to 40–60% and repeat."));
  } else add(8, "na", "SoC not readable by the unauthorised app. Confirm it on the official app.");

  add(9, o.defaultConfig ? "pass" : "warn",
    o.defaultConfig ? "Tester confirmed the as-delivered configuration." : "Tester did not confirm the default configuration.");

  const d = o.disclosure;
  const missing = Object.entries({ chipset: d.chipset, profiles: d.profiles, services: d.services, "pairing method": d.pairingMethod, commands: d.commands })
    .filter(([, v]) => !v?.trim()).map(([k]) => k);
  add(10, missing.length ? "warn" : "pass", missing.length ? `Missing: ${missing.join(", ")}.` : "All five disclosure items recorded.");

  if (t && t.cells.length) {
    const sum = t.cells.reduce((a, b) => a + b, 0);
    const dev = t.packVoltage ? Math.abs(sum - t.packVoltage) / t.packVoltage : 1;
    const tempsOk = t.temps.every((x) => x > -20 && x < 70);
    add(11, dev < 0.02 && tempsOk ? "pass" : "warn",
      `Cell sum ${sum.toFixed(2)} V vs pack ${t.packVoltage} V (${(dev * 100).toFixed(1)}% apart); temperatures ${tempsOk ? "in range" : "out of range"}.`);
  } else add(11, "na", "No cell data available.");

  const grade = gradeOf(r);
  return { results: r, grade, verdict: verdictOf(grade), uniformity: uniformity(t?.cells) };
}

export function gradeOf(results: TestResult[]): Grade {
  return gradeFor(results, SAFETY_CRITICAL);
}

/** Shared grading rule for every product: D = a safety-critical fail, C = any other fail, B = warnings, A = clean. */
export function gradeFor(results: TestResult[], safetyCritical: number[]): Grade {
  const fails = results.filter((x) => x.outcome === "fail").map((x) => x.id);
  if (fails.some((id) => safetyCritical.includes(id))) return "D";
  if (fails.length) return "C";
  if (results.some((x) => x.outcome === "warn")) return "B";
  return "A";
}

export const verdictOf = (g: Grade): VerdictName => (g === "A" ? "FIT" : g === "B" ? "CONDITIONAL" : "UNFIT");
