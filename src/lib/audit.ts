// Builds the CyberSafe audit: per-report (any user with access) and portfolio (business plans).
// Pure functions over stored report data, so the same logic renders pages and is unit-tested.
import type { Grade, TestOutcome, TestResult, VerdictName } from "./bms/types.ts";
import type { ProductCode } from "./report/bin.ts";
import { PRODUCTS } from "./products/index.ts";
import { MAPPINGS, STANDARDS, standardById } from "./standards.ts";

export type Severity = "Critical" | "High" | "Medium" | "Info" | "Pass";
export const SEVERITY_ORDER: Severity[] = ["Critical", "High", "Medium", "Info", "Pass"];

export interface AuditInput {
  id: string; productType: string; assetId: string; siteName: string | null; oem: string | null; bmsModel: string | null;
  verdict: VerdictName; grade: string; simulated: boolean; createdAt: Date | string; tester: string | null; sha256: string; keyId: string;
  tests: TestResult[];
}

export interface Finding {
  checkId: number; title: string; group: string; outcome: TestOutcome; severity: Severity; note: string;
  refs: { std: string; standard: string; ref: string }[]; remediation: string;
}

export function severityOf(outcome: TestOutcome, safetyCritical: boolean): Severity {
  if (outcome === "fail") return safetyCritical ? "Critical" : "High";
  if (outcome === "warn") return "Medium";
  if (outcome === "na") return "Info";
  return "Pass";
}

export function buildAudit(r: AuditInput) {
  const product = PRODUCTS.find((p) => p.id === r.productType) ?? PRODUCTS[0];
  const map = MAPPINGS[product.id as ProductCode];
  const findings: Finding[] = r.tests.map((t) => {
    const def = product.tests.find((d) => d.id === t.id);
    const m = map[t.id];
    return {
      checkId: t.id, title: def?.title ?? `Check ${t.id}`, group: def?.group ?? "", outcome: t.outcome,
      severity: severityOf(t.outcome, !!def?.safetyCritical), note: t.note,
      refs: (m?.refs ?? []).map((x) => ({ ...x, standard: standardById(x.std).name })),
      remediation: t.outcome === "pass" ? "" : m?.remediation ?? "",
    };
  });
  const counts = Object.fromEntries(SEVERITY_ORDER.map((s) => [s, findings.filter((f) => f.severity === s).length])) as Record<Severity, number>;
  const stdIds = [...new Set(findings.flatMap((f) => f.refs.map((x) => x.std)))];
  const coverage = stdIds.map((id) => {
    const fs = findings.filter((f) => f.refs.some((x) => x.std === id));
    const tested = fs.filter((f) => f.outcome !== "na");
    return {
      standard: standardById(id), checks: fs.length, tested: tested.length,
      passed: tested.filter((f) => f.outcome === "pass").length,
      gaps: tested.filter((f) => f.outcome === "fail" || f.outcome === "warn").length,
    };
  });
  const risk = counts.Critical ? "Critical" : counts.High ? "High" : counts.Medium ? "Medium" : "Low";
  const priorities = findings.filter((f) => f.severity !== "Pass" && f.severity !== "Info")
    .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  return { product, findings, counts, coverage, risk, priorities, summary: summaryText(r, product.short, risk, counts) };
}

function summaryText(r: AuditInput, short: string, risk: string, c: Record<Severity, number>) {
  const issues = c.Critical + c.High + c.Medium;
  const lead = `${short} ${r.assetId}${r.siteName ? ` at ${r.siteName}` : ""} was assessed against ${r.tests.length} checks and rated ${r.verdict} (grade ${r.grade}).`;
  if (!issues) return `${lead} No issues were found from the tested access points. Overall risk: Low.`;
  return `${lead} ${issues} issue(s) found: ${c.Critical} critical, ${c.High} high and ${c.Medium} medium. Overall risk: ${risk}.`
    + (c.Critical ? " Critical items let an unauthorised party affect safety-relevant functions and should be fixed before the asset is relied on." : "");
}

/* ---------- Portfolio audit across many reports (B2B) ---------- */
export function buildPortfolio(reports: AuditInput[]) {
  const latest = new Map<string, AuditInput>();
  for (const r of [...reports].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))) {
    const key = `${r.productType}:${r.assetId}`;
    if (!latest.has(key)) latest.set(key, r);
  }
  const assets = [...latest.values()].map((r) => ({ report: r, audit: buildAudit(r) }));
  const grades: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
  for (const a of assets) grades[a.report.grade] = (grades[a.report.grade] ?? 0) + 1;

  const recurring = new Map<string, { product: string; title: string; severity: Severity; assets: number; remediation: string }>();
  for (const a of assets) for (const f of a.audit.findings) {
    if (f.severity === "Pass" || f.severity === "Info") continue;
    const key = `${a.audit.product.id}:${f.checkId}`;
    const e = recurring.get(key) ?? { product: a.audit.product.short, title: f.title, severity: f.severity, assets: 0, remediation: f.remediation };
    e.assets += 1;
    if (SEVERITY_ORDER.indexOf(f.severity) < SEVERITY_ORDER.indexOf(e.severity)) e.severity = f.severity;
    recurring.set(key, e);
  }
  const topIssues = [...recurring.values()].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || b.assets - a.assets);

  const coverage = STANDARDS.map((s) => {
    const rows = assets.flatMap((a) => a.audit.coverage.filter((c) => c.standard.id === s.id));
    return { standard: s, assets: rows.length, tested: rows.reduce((n, c) => n + c.tested, 0), gaps: rows.reduce((n, c) => n + c.gaps, 0) };
  }).filter((c) => c.assets > 0);

  return {
    assets, grades, topIssues, coverage, reportsConsidered: reports.length,
    critical: assets.filter((a) => a.audit.counts.Critical > 0).length,
  };
}

export const GRADES: Grade[] = ["A", "B", "C", "D"];
