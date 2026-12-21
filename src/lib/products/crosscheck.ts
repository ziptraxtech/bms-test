// Two-channel cross-check for EV chargers. Zeflash measures the charging session with its own sensors and sends the
// readings over its own SIM to AWS; the charger reports its meter to the CMS as OCPP MeterValues. The two channels share
// nothing, so a charger that under- or over-reports energy, rolls back its meter register or drops readings shows up
// as a disagreement between them. Pure functions: parsed and graded on the server, unit-tested with plain Node.
import { gradeFor, verdictOf, type TestDef } from "../bms/suite.ts";
import type { Evaluation, TestResult } from "../bms/types.ts";

export interface Sample { t: number; energyWh?: number; powerW?: number; voltageV?: number; currentA?: number }

/** How far the two channels may disagree before a check warns or fails. Relative values are fractions (0.02 = 2%).
 *  Pass at or below `pass`; warn up to `warn`; fail above. Energy is the billing figure, so it is the strictest. */
export const TOLERANCES = {
  energy: { pass: 0.02, warn: 0.05 },
  power: { pass: 0.05, warn: 0.1 },
  voltage: { pass: 0.03, warn: 0.06 },
  current: { pass: 0.05, warn: 0.1 },
  /** Start times further apart than this suggest a clock problem or a different session. */
  clockSkewS: 120,
  /** A silence in the OCPP readings longer than this, while Zeflash shows current flowing, is a gap. */
  maxGapS: 900,
} as const;

/* ---------------- parsing ---------------- */

const toMs = (v: unknown): number | null => {
  if (typeof v === "number") return v > 1e12 ? v : v * 1000;
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim();
  if (/^\d+(\.\d+)?$/.test(s)) { const n = Number(s); return n > 1e12 ? n : n * 1000; }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
};

const SCALE: Record<string, number> = { wh: 1, kwh: 1000, w: 1, kw: 1000, v: 1, a: 1 };

interface SampledValue { value: string | number; measurand?: string; unit?: string; unitOfMeasure?: { unit?: string; multiplier?: number }; phase?: string; context?: string }
interface MeterValue { timestamp: string; sampledValue: SampledValue[] }

/** Finds MeterValues entries in an OCPP 1.6 or 2.0.1 log: raw CALL frames, {meterValue:[...]} objects, or a bare array. */
function meterValuesOf(x: unknown, out: MeterValue[] = []): MeterValue[] {
  if (Array.isArray(x)) {
    if (x[0] === 2 && x[2] === "MeterValues" && x[3]) return meterValuesOf(x[3], out);
    for (const y of x) meterValuesOf(y, out);
  } else if (x && typeof x === "object") {
    const o = x as Record<string, unknown>;
    if (typeof o.timestamp === "string" && Array.isArray(o.sampledValue)) out.push(o as unknown as MeterValue);
    else for (const k of ["meterValue", "meterValues", "payload", "messages", "data"]) if (k in o) meterValuesOf(o[k], out);
  }
  return out;
}

export function parseOcpp(text: string): Sample[] {
  let json: unknown;
  try { json = JSON.parse(text); }
  catch { json = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch { return null; } }); }
  const out: Sample[] = [];
  for (const mv of meterValuesOf(json)) {
    const t = toMs(mv.timestamp);
    if (t === null) continue;
    const s: Sample = { t };
    const phases: Record<string, number[]> = { v: [], a: [] };
    for (const sv of mv.sampledValue) {
      const measurand = sv.measurand ?? "Energy.Active.Import.Register"; // the OCPP default
      const unit = (sv.unit ?? sv.unitOfMeasure?.unit ?? "").toLowerCase();
      const mult = sv.unitOfMeasure?.multiplier ? 10 ** sv.unitOfMeasure.multiplier : 1;
      const raw = Number(sv.value);
      if (!Number.isFinite(raw)) continue;
      const val = raw * (SCALE[unit] ?? 1) * mult;
      if (measurand === "Energy.Active.Import.Register" && !sv.phase) s.energyWh = unit ? val : raw;
      else if (measurand === "Power.Active.Import" && !sv.phase) s.powerW = val;
      else if (measurand === "Voltage") (sv.phase ? phases.v : (s.voltageV = val, phases.v)).push(val);
      else if (measurand === "Current.Import") { if (sv.phase) phases.a.push(val); else s.currentA = val; }
    }
    if (s.voltageV === undefined && phases.v.length) s.voltageV = phases.v.reduce((a, b) => a + b, 0) / phases.v.length;
    if (s.currentA === undefined && phases.a.length) s.currentA = phases.a.reduce((a, b) => a + b, 0) / phases.a.length;
    out.push(s);
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Zeflash export: CSV with a timestamp column and any of energy_wh / energy_kwh, power_w / power_kw, voltage_v, current_a. */
export function parseZeflash(text: string): Sample[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const head = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/[\s()]+/g, "_").replace(/_+$/, ""));
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const ti = col("timestamp", "time", "ts", "datetime");
  const e = col("energy_wh"), ek = col("energy_kwh"), p = col("power_w"), pk = col("power_kw"), v = col("voltage_v", "voltage"), a = col("current_a", "current");
  if (ti < 0) return [];
  const out: Sample[] = [];
  for (const line of lines.slice(1)) {
    const c = line.split(",");
    const t = toMs(c[ti]);
    if (t === null) continue;
    const n = (i: number, k = 1) => (i >= 0 && c[i]?.trim() !== "" && Number.isFinite(Number(c[i])) ? Number(c[i]) * k : undefined);
    out.push({ t, energyWh: n(e) ?? n(ek, 1000), powerW: n(p) ?? n(pk, 1000), voltageV: n(v), currentA: n(a) });
  }
  return out.sort((x, y) => x.t - y.t);
}

/* ---------------- comparison ---------------- */

type Key = "energyWh" | "powerW" | "voltageV" | "currentA";
const series = (s: Sample[], k: Key) => s.filter((x) => x[k] !== undefined).map((x) => ({ t: x.t, v: x[k] as number }));

/** Linear interpolation of a series at time t; null outside its range. */
function at(xs: { t: number; v: number }[], t: number): number | null {
  if (!xs.length || t < xs[0].t || t > xs[xs.length - 1].t) return null;
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m].t <= t) lo = m; else hi = m; }
  const a = xs[lo], b = xs[hi];
  return b.t === a.t ? a.v : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export interface CrossCheckSummary {
  ocppSamples: number; zeflashSamples: number; overlapMin: number; skewS: number;
  energyOcppWh: number | null; energyZeflashWh: number | null;
  diffs: Partial<Record<"energy" | "power" | "voltage" | "current", number>>;
  rollbacks: number; maxGapS: number;
}

function grade(id: number, what: string, diff: number, tol: { pass: number; warn: number }, detail = ""): TestResult {
  const outcome = diff <= tol.pass ? "pass" : diff <= tol.warn ? "warn" : "fail";
  return { id, outcome, note: `${what} differ by ${pct(diff)} (pass ≤ ${pct(tol.pass)}, fail > ${pct(tol.warn)})${detail}.` };
}

export const CROSSCHECK_TESTS: TestDef[] = [
  { id: 1, group: "Conditions", title: "Same session on both channels", description: "The Zeflash and OCPP readings cover the same charging session." },
  { id: 2, group: "Integrity", title: "Clocks agree", description: "Session start times on the two channels match." },
  { id: 3, group: "Integrity", title: "Energy delivered agrees", description: "kWh reported to the CMS matches what Zeflash measured. The billing figure.", safetyCritical: true },
  { id: 4, group: "Integrity", title: "Power agrees", description: "Power over the session, compared sample by sample." },
  { id: 5, group: "Integrity", title: "Voltage agrees", description: "Supply voltage on both channels." },
  { id: 6, group: "Integrity", title: "Current agrees", description: "Charging current on both channels." },
  { id: 7, group: "Integrity", title: "Meter register never goes backwards", description: "The charger's energy register only increases. A rollback means reset or tampering.", safetyCritical: true },
  { id: 8, group: "Integrity", title: "No missing readings", description: "The charger kept reporting while Zeflash saw current flowing." },
];
const SAFETY = CROSSCHECK_TESTS.filter((t) => t.safetyCritical).map((t) => t.id);

export function evaluateCrossCheck(ocpp: Sample[], zef: Sample[]): { evaluation: Evaluation; summary: CrossCheckSummary } {
  const r: TestResult[] = [];
  const sum: CrossCheckSummary = { ocppSamples: ocpp.length, zeflashSamples: zef.length, overlapMin: 0, skewS: 0, energyOcppWh: null, energyZeflashWh: null, diffs: {}, rollbacks: 0, maxGapS: 0 };
  const done = () => { const g = gradeFor(r, SAFETY); return { evaluation: { results: r, grade: g, verdict: verdictOf(g), uniformity: { score: null, spreadMv: null, label: null, outliers: [] } }, summary: sum }; };

  if (ocpp.length < 2 || zef.length < 2) {
    r.push({ id: 1, outcome: "fail", note: `Not enough readings: ${ocpp.length} OCPP, ${zef.length} Zeflash. Each channel needs at least 2.` });
    for (let id = 2; id <= 8; id++) r.push({ id, outcome: "na", note: "Not enough readings to compare." });
    return done();
  }

  // 1. Overlap.
  const start = Math.max(ocpp[0].t, zef[0].t), end = Math.min(ocpp.at(-1)!.t, zef.at(-1)!.t);
  const span = Math.max(ocpp.at(-1)!.t, zef.at(-1)!.t) - Math.min(ocpp[0].t, zef[0].t);
  const overlap = Math.max(0, end - start);
  sum.overlapMin = Math.round(overlap / 60000);
  const share = span ? overlap / span : 0;
  r.push({ id: 1, outcome: share >= 0.8 ? "pass" : share >= 0.5 ? "warn" : "fail",
    note: `The channels overlap for ${Math.round(overlap / 60000)} min, ${pct(share)} of the session${share < 0.5 ? ": probably not the same session" : ""}.` });

  // 2. Clock skew.
  sum.skewS = Math.round(Math.abs(ocpp[0].t - zef[0].t) / 1000);
  r.push({ id: 2, outcome: sum.skewS <= TOLERANCES.clockSkewS ? "pass" : "warn", note: `Start times ${sum.skewS} s apart (limit ${TOLERANCES.clockSkewS} s).` });

  if (overlap <= 0) {
    for (let id = 3; id <= 8; id++) r.push({ id, outcome: "na", note: "The channels don't overlap in time." });
    return done();
  }

  // 3. Energy over the common window.
  const eo = series(ocpp, "energyWh"), ez = series(zef, "energyWh");
  const [o0, o1, z0, z1] = [at(eo, start), at(eo, end), at(ez, start), at(ez, end)];
  if (o0 === null || o1 === null || z0 === null || z1 === null) r.push({ id: 3, outcome: "na", note: "Energy readings missing on one channel." });
  else {
    sum.energyOcppWh = Math.round(o1 - o0); sum.energyZeflashWh = Math.round(z1 - z0);
    const d = Math.abs((o1 - o0) - (z1 - z0)) / Math.max(1, z1 - z0);
    sum.diffs.energy = d;
    const dir = o1 - o0 < z1 - z0 ? "under-reports" : "over-reports";
    r.push(grade(3, "Energy readings", d, TOLERANCES.energy, `: CMS ${(sum.energyOcppWh / 1000).toFixed(2)} kWh, Zeflash ${(sum.energyZeflashWh / 1000).toFixed(2)} kWh${d > TOLERANCES.energy.pass ? `; the charger ${dir}` : ""}`));
  }

  // 4–6. Sample-by-sample comparisons at the OCPP timestamps.
  const compare = (id: number, k: Key, name: "power" | "voltage" | "current", label: string) => {
    const zs = series(zef, k);
    const rel = series(ocpp, k).filter((x) => x.t >= start && x.t <= end).flatMap((x) => {
      const z = at(zs, x.t);
      return z === null || Math.abs(z) < 1e-6 ? [] : [Math.abs(x.v - z) / Math.abs(z)];
    });
    if (rel.length < 2) return r.push({ id, outcome: "na", note: `${label} not reported on both channels.` });
    sum.diffs[name] = median(rel);
    r.push(grade(id, label, median(rel), TOLERANCES[name], ` (median over ${rel.length} samples)`));
  };
  compare(4, "powerW", "power", "Power readings");
  compare(5, "voltageV", "voltage", "Voltage readings");
  compare(6, "currentA", "current", "Current readings");

  // 7. Register rollbacks.
  const back = eo.slice(1).filter((x, k) => x.v < eo[k].v - 0.5);
  sum.rollbacks = back.length;
  r.push(!eo.length ? { id: 7, outcome: "na", note: "The charger reported no energy register." }
    : back.length ? { id: 7, outcome: "fail", note: `The energy register went backwards ${back.length} time(s), first at ${new Date(back[0].t).toISOString().slice(11, 19)} UTC.` }
    : { id: 7, outcome: "pass", note: `The register only increased across ${eo.length} readings.` });

  // 8. Gaps in OCPP while Zeflash shows current flowing.
  const za = series(zef, "currentA").length ? series(zef, "currentA") : series(zef, "powerW");
  let worst = 0;
  for (let k = 1; k < ocpp.length; k++) {
    const gap = (ocpp[k].t - ocpp[k - 1].t) / 1000;
    const mid = at(za, (ocpp[k].t + ocpp[k - 1].t) / 2);
    if (gap > worst && (mid === null || mid > 1)) worst = gap;
  }
  sum.maxGapS = Math.round(worst);
  r.push(worst > TOLERANCES.maxGapS
    ? { id: 8, outcome: "warn", note: `The charger was silent for ${Math.round(worst / 60)} min while charging (limit ${TOLERANCES.maxGapS / 60} min).` }
    : { id: 8, outcome: "pass", note: `Longest interval between charger readings: ${Math.round(worst)} s.` });

  return done();
}

/* ---------------- sample sessions (simulator) ---------------- */

/** A 60-minute 7.4 kW AC session. `tampered`: the charger under-reports energy by 12% in the second half and its
 *  register rolls back once, as a manipulated meter would. */
export function sampleSession(tampered: boolean, startIso = "2026-12-01T09:00:00Z") {
  const t0 = Date.parse(startIso);
  const meterValue: MeterValue[] = [];
  const rows = ["timestamp,energy_wh,power_w,voltage_v,current_a"];
  let eTrue = 0, eCms = 120_000;
  for (let m = 0; m <= 60; m++) {
    const p = 7200 + 150 * Math.sin(m / 5), v = 230 + 2 * Math.sin(m / 7), a = p / v;
    if (m) { eTrue += p / 60; eCms += (tampered && m > 30 ? 0.88 : 1) * p / 60; }
    rows.push(`${new Date(t0 + m * 60_000 + 7_000).toISOString()},${eTrue.toFixed(1)},${p.toFixed(0)},${v.toFixed(1)},${a.toFixed(2)}`);
    if (m % 5 === 0) {
      const reg = tampered && m === 45 ? eCms - 2000 : eCms;
      meterValue.push({ timestamp: new Date(t0 + m * 60_000).toISOString(), sampledValue: [
        { value: reg.toFixed(0), measurand: "Energy.Active.Import.Register", unit: "Wh", context: "Sample.Periodic" },
        { value: (p * (tampered && m > 30 ? 0.88 : 1)).toFixed(0), measurand: "Power.Active.Import", unit: "W" },
        { value: v.toFixed(1), measurand: "Voltage", unit: "V" },
        { value: a.toFixed(2), measurand: "Current.Import", unit: "A" },
      ] });
    }
  }
  const ocpp = meterValue.map((mv, k) => [2, `mv-${k}`, "MeterValues", { connectorId: 1, transactionId: 4211, meterValue: [mv] }]);
  return { ocpp: JSON.stringify(ocpp, null, 1), zeflash: rows.join("\n") };
}
