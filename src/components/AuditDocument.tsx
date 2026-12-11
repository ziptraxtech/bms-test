import { Fragment } from "react";
import type { buildAudit, AuditInput, Severity } from "@/lib/audit";
import { cx, fmtDate } from "./ui";

const SEV: Record<Severity, string> = {
  Critical: "bg-fail text-white", High: "bg-fail-bg text-fail", Medium: "bg-warn-bg text-warn", Info: "bg-surface text-muted", Pass: "bg-pass-bg text-pass",
};
export const SeverityBadge = ({ s }: { s: Severity }) => <span className={cx("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", SEV[s])}>{s}</span>;

/** The printable audit report for one test. Print → "Save as PDF" gives the client a PDF. */
export function AuditDocument({ r, a, account }: { r: AuditInput; a: ReturnType<typeof buildAudit>; account: { name: string; company: string | null } }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white print:rounded-none print:border-0">
      <header className="bg-cobalt-600 px-8 py-7 text-white print:px-0">
        <p className="text-sm text-cobalt-100">ZipsureAI CyberSafe · Security audit report</p>
        <h1 className="mt-1 text-3xl font-bold">{a.product.label}: {r.assetId}</h1>
        <p className="mt-2 text-sm text-cobalt-100">Report {r.id} · tested {fmtDate(r.createdAt)} · prepared for {account.company || account.name}</p>
      </header>

      <div className="space-y-10 px-8 py-8 print:px-0">
        {r.simulated && <p className="rounded-lg bg-fail-bg px-4 py-2 text-sm font-semibold text-fail">Based on a SIMULATED test. Not an assessment of real equipment.</p>}

        <section className="grid gap-6 md:grid-cols-[minmax(0,1fr)_220px]">
          <div>
            <h2 className="mb-2 text-xl font-semibold">1. Executive summary</h2>
            <p className="text-[15px] leading-relaxed">{a.summary}</p>
          </div>
          <div className="rounded-xl border border-line p-4">
            <p className="text-sm text-muted">Overall risk</p>
            <p className={cx("font-display text-3xl font-bold", a.risk === "Critical" || a.risk === "High" ? "text-fail" : a.risk === "Medium" ? "text-warn" : "text-pass")}>{a.risk}</p>
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
              {(["Critical", "High", "Medium", "Info", "Pass"] as Severity[]).map((s) => <Fragment key={s}><dt><SeverityBadge s={s} /></dt><dd className="text-right font-semibold tabular-nums">{a.counts[s]}</dd></Fragment>)}
            </dl>
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-semibold">2. Scope and method</h2>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[15px]">
            <dt className="text-muted">Asset</dt><dd>{a.product.label} · {a.product.assetLabel} <span className="font-mono">{r.assetId}</span></dd>
            {r.siteName && <><dt className="text-muted">Site</dt><dd>{r.siteName}</dd></>}
            <dt className="text-muted">Make / model</dt><dd>{[r.oem, r.bmsModel].filter(Boolean).join(" · ") || "Not recorded"}</dd>
            <dt className="text-muted">Tester</dt><dd>{r.tester || "—"}</dd>
            <dt className="text-muted">Method</dt><dd>{a.product.standard}. {a.product.tests.length} checks, run {a.product.runsOn === "browser" ? "from a Bluetooth-capable browser" : "by the Zipsure field agent on site"}.</dd>
            <dt className="text-muted">Evidence</dt><dd className="break-all font-mono text-[13px]">Signed report file, SHA-256 {r.sha256.slice(0, 32)}…, Ed25519 key {r.keyId}</dd>
          </dl>
          <p className="mt-3 text-sm text-muted">
            Tests were authorized by the asset owner and were non-destructive: listen-only or read-only probes, no passwords tried, nothing written to the equipment.
            Results describe what was observable from the test position at the time of the test.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">3. Standards coverage</h2>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[640px] text-[14px]">
              <thead className="bg-surface text-left text-[13px] text-muted"><tr>
                <th className="px-4 py-2 font-medium">Standard / protocol</th><th className="px-4 py-2 font-medium">Issuer</th>
                <th className="px-4 py-2 text-right font-medium">Checks</th><th className="px-4 py-2 text-right font-medium">Tested</th><th className="px-4 py-2 text-right font-medium">Passed</th><th className="px-4 py-2 text-right font-medium">Gaps</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {a.coverage.map((c) => (
                  <tr key={c.standard.id}>
                    <td className="px-4 py-2"><span className="font-medium">{c.standard.name}</span><span className="block text-xs text-muted">{c.standard.scope}</span></td>
                    <td className="px-4 py-2 text-muted">{c.standard.issuer}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{c.checks}</td><td className="px-4 py-2 text-right tabular-nums">{c.tested}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{c.passed}</td>
                    <td className={cx("px-4 py-2 text-right font-semibold tabular-nums", c.gaps ? "text-fail" : "text-pass")}>{c.gaps}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">A field assessment against these documents, not a certification or type approval under any of them.</p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">4. Findings</h2>
          <ol className="space-y-4">
            {a.findings.map((f) => (
              <li key={f.checkId} className="break-inside-avoid rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold"><span className="mr-2 font-display text-muted">#{f.checkId}</span>{f.title}</p>
                  <SeverityBadge s={f.severity} />
                </div>
                <p className="mt-1 text-[14px]">{f.note}</p>
                <p className="mt-2 text-[13px] text-muted"><span className="font-medium text-ink">Standards: </span>{f.refs.map((x) => `${x.standard} — ${x.ref}`).join("; ")}</p>
                {f.remediation && <p className="mt-1 text-[13px]"><span className="font-medium">Recommended fix: </span>{f.remediation}</p>}
              </li>
            ))}
          </ol>
        </section>

        {a.priorities.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-semibold">5. Remediation plan</h2>
            <ol className="list-decimal space-y-2 pl-5 text-[15px]">
              {a.priorities.map((f) => <li key={f.checkId}><SeverityBadge s={f.severity} /> <span className="font-medium">{f.title}:</span> {f.remediation}</li>)}
            </ol>
            <p className="mt-2 text-sm text-muted">Fix Critical items first, then retest: a retest issues a new signed report linked to the same asset.</p>
          </section>
        )}

        <footer className="border-t border-line pt-4 text-xs text-muted">
          Issued by ZipsureAI CyberSafe, Zipbolt Innovations Pvt. Ltd., Gurgaon. The underlying test result is signed and can be verified at /verify with report ID {r.id}.
          This audit is a point-in-time field assessment; it does not certify compliance with any regulation or standard.
        </footer>
      </div>
    </article>
  );
}
