import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildPortfolio, GRADES, type AuditInput } from "@/lib/audit";
import { activePlan, canPortfolio } from "@/lib/entitlements";
import { PRODUCTS } from "@/lib/products";
import type { TestResult } from "@/lib/bms/types";
import { SeverityBadge } from "@/components/AuditDocument";
import { PrintButton } from "@/components/PrintButton";
import { Card, Empty, Input, LinkButton, PageHeader, Select, Stat, VerdictBadge, cx, fmtDate } from "@/components/ui";

export const metadata = { title: "Portfolio audit" };
const day = (d: Date) => d.toISOString().slice(0, 10);

export default async function Portfolio({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; product?: string; sim?: string }> }) {
  const user = await requireUser();
  if (!(await canPortfolio(user))) {
    return (
      <>
        <PageHeader title="Portfolio audit" subtitle="One audit across every charger, battery, BESS site and vehicle you test." />
        <Card title="Included with CyberSafe Business and Enterprise">
          <p className="text-[15px]">The portfolio audit combines the latest result for each asset into one report: grade spread, issues that recur across sites,
            standards coverage, and an asset-by-asset table with links to each audit. It is built for operators, fleets and OEMs reporting to clients, insurers or boards.</p>
          <LinkButton href="/billing#annual" className="mt-4">See business plans</LinkButton>
        </Card>
      </>
    );
  }
  const sp = await searchParams;
  const to = sp.to ? new Date(sp.to + "T23:59:59Z") : new Date();
  const from = sp.from ? new Date(sp.from + "T00:00:00Z") : new Date(to.getTime() - 365 * 864e5);
  const product = PRODUCTS.some((p) => p.id === sp.product) ? sp.product : undefined;
  const where: Prisma.ReportWhereInput = {
    ...(user.role === "ADMIN" ? {} : { userId: user.id }), createdAt: { gte: from, lte: to },
    ...(product ? { productType: product } : {}), ...(sp.sim === "1" ? {} : { simulated: false }),
  };
  const unlocked = (await prisma.auditUnlock.findMany({ where: { userId: user.id }, select: { reportId: true } })).map((u) => u.reportId);
  // Free wireless tests join the portfolio only once unlocked.
  if (user.role !== "ADMIN") where.OR = [{ tier: "full" }, { id: { in: unlocked } }];
  const rows = await prisma.report.findMany({ where, orderBy: { createdAt: "desc" }, take: 2000 });
  const p = buildPortfolio(rows.map((r) => ({ ...r, tests: r.tests as unknown as TestResult[] }) as AuditInput));
  const plan = await activePlan(user.id);
  const me = await prisma.user.findUnique({ where: { id: user.id }, select: { companyName: true, organisation: true, name: true } });
  const maxG = Math.max(1, ...GRADES.map((g) => p.grades[g] ?? 0));

  return (
    <>
      <PageHeader title="Portfolio audit" subtitle={`${me?.companyName || me?.organisation || me?.name} · ${fmtDate(from).split(",")[0]} to ${fmtDate(to).split(",")[0]}${plan ? ` · ${plan.plan.name}` : ""}`} actions={<PrintButton />} />
      <form className="no-print mb-6 grid gap-3 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto_auto]">
        <Input type="date" name="from" defaultValue={day(from)} aria-label="From" />
        <Input type="date" name="to" defaultValue={day(to)} aria-label="To" />
        <Select name="product" defaultValue={product || ""} aria-label="Device type"><option value="">All device types</option>{PRODUCTS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="sim" value="1" defaultChecked={sp.sim === "1"} className="h-5 w-5 accent-cobalt-600" /> Include simulated</label>
        <button className="min-h-11 rounded-lg border border-cobalt-600 bg-white px-4 font-semibold text-cobalt-600">Update</button>
      </form>

      {p.assets.length === 0 ? <Empty title="No reports in this period">Change the dates or device type, or run tests first.</Empty> : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Assets assessed" value={p.assets.length} note={`latest of ${p.reportsConsidered} report(s)`} />
            <Stat label="Assets with critical issues" value={p.critical} note="safety-relevant functions reachable" />
            <Stat label="Fit (grade A)" value={p.grades.A ?? 0} />
            <Stat label="Unfit (grade C or D)" value={(p.grades.C ?? 0) + (p.grades.D ?? 0)} />
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <Card title="Grade spread">
              <ul className="space-y-2">
                {GRADES.map((g) => (
                  <li key={g} className="grid grid-cols-[2rem_minmax(0,1fr)_2.5rem] items-center gap-3">
                    <span className="font-display text-lg font-bold">{g}</span>
                    <span className="h-5 rounded bg-surface"><span className={cx("block h-5 rounded", g === "A" ? "bg-cobalt-600" : g === "B" ? "bg-warn" : "bg-fail")} style={{ width: `${((p.grades[g] ?? 0) / maxG) * 100}%` }} /></span>
                    <span className="text-right tabular-nums">{p.grades[g] ?? 0}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Issues across the portfolio">
              {p.topIssues.length === 0 ? <p className="text-muted">No issues found.</p> : (
                <ul className="-my-2 divide-y divide-line">
                  {p.topIssues.slice(0, 10).map((i) => (
                    <li key={i.product + i.title} className="py-3">
                      <p className="flex flex-wrap items-center gap-2"><SeverityBadge s={i.severity} /><span className="font-medium">{i.title}</span><span className="text-sm text-muted">{i.product} · {i.assets} asset(s)</span></p>
                      <p className="mt-1 text-[13px] text-muted">{i.remediation}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card title="Standards coverage">
            <div className="-mx-5 overflow-x-auto">
              <table className="w-full min-w-[560px] text-[14px]">
                <thead className="text-left text-[13px] text-muted"><tr><th className="px-5 py-2 font-medium">Standard / protocol</th><th className="px-5 py-2 text-right font-medium">Assets</th><th className="px-5 py-2 text-right font-medium">Checks tested</th><th className="px-5 py-2 text-right font-medium">Gaps</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {p.coverage.map((c) => (
                    <tr key={c.standard.id}><td className="px-5 py-2"><span className="font-medium">{c.standard.name}</span><span className="block text-xs text-muted">{c.standard.issuer}</span></td>
                      <td className="px-5 py-2 text-right tabular-nums">{c.assets}</td><td className="px-5 py-2 text-right tabular-nums">{c.tested}</td>
                      <td className={cx("px-5 py-2 text-right font-semibold tabular-nums", c.gaps ? "text-fail" : "text-pass")}>{c.gaps}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Assets">
            <div className="-mx-5 overflow-x-auto">
              <table className="w-full min-w-[720px] text-[14px]">
                <thead className="text-left text-[13px] text-muted"><tr><th className="px-5 py-2 font-medium">Asset</th><th className="px-5 py-2 font-medium">Type</th><th className="px-5 py-2 font-medium">Site</th><th className="px-5 py-2 font-medium">Result</th><th className="px-5 py-2 font-medium">Risk</th><th className="px-5 py-2 text-right font-medium">Tested</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {p.assets.map(({ report: r, audit: a }) => (
                    <tr key={r.id}>
                      <td className="px-5 py-2"><Link className="font-mono text-[13px] text-cobalt-600 hover:underline" href={`/reports/${r.id}/audit`}>{r.assetId}</Link></td>
                      <td className="px-5 py-2">{a.product.short}</td><td className="px-5 py-2 text-muted">{r.siteName || "—"}</td>
                      <td className="px-5 py-2"><VerdictBadge verdict={r.verdict} /> <span className="ml-1 font-display font-bold">{r.grade}</span></td>
                      <td className="px-5 py-2">{a.risk}</td><td className="px-5 py-2 text-right text-muted tabular-nums">{fmtDate(r.createdAt).split(",")[0]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <p className="text-xs text-muted">Portfolio audit by ZipsureAI CyberSafe from signed field-test results; each asset uses its latest report in the period. A point-in-time assessment against the listed standards, not a certification.</p>
        </div>
      )}
    </>
  );
}
