import Link from "next/link";
import type { Prisma, Verdict } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { productOf } from "@/lib/products";
import { Empty, Input, LinkButton, PageHeader, Select, VerdictBadge, fmtDate } from "@/components/ui";

export const metadata = { title: "Reports" };
const PAGE = 25;

export default async function Reports({ searchParams }: { searchParams: Promise<{ q?: string; verdict?: string; sim?: string; page?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = (sp.q || "").trim().toUpperCase();
  const verdict = ["FIT", "CONDITIONAL", "UNFIT"].includes(sp.verdict || "") ? (sp.verdict as Verdict) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.ReportWhereInput = {
    ...(user.role === "ADMIN" ? {} : { userId: user.id }),
    ...(q ? { OR: [{ assetId: { contains: q, mode: "insensitive" } }, { id: { contains: q } }, { siteName: { contains: q, mode: "insensitive" } }, { bmsModel: { contains: q, mode: "insensitive" } }] } : {}),
    ...(verdict ? { verdict } : {}),
    ...(sp.sim === "live" ? { simulated: false } : sp.sim === "sim" ? { simulated: true } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.report.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE,
      select: { id: true, productType: true, assetId: true, bpan: true, oem: true, bmsModel: true, grade: true, verdict: true, simulated: true, createdAt: true } }),
    prisma.report.count({ where }),
  ]);
  const qs = (p: number) => `?${new URLSearchParams({ ...(q && { q }), ...(verdict && { verdict }), ...(sp.sim && { sim: sp.sim }), page: String(p) })}`;

  return (
    <>
      <PageHeader title="Reports" subtitle="Every signed report, searchable by asset ID or BPAN, report ID, site or model." actions={<LinkButton href="/tests/new">New test</LinkButton>} />
      <form className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_160px_auto]">
        <Input name="q" defaultValue={q} placeholder="Search asset ID, BPAN, report ID, site or model" aria-label="Search" />
        <Select name="verdict" defaultValue={verdict || ""} aria-label="Verdict"><option value="">All verdicts</option><option>FIT</option><option>CONDITIONAL</option><option>UNFIT</option></Select>
        <Select name="sim" defaultValue={sp.sim || ""} aria-label="Source"><option value="">Live and simulated</option><option value="live">Live only</option><option value="sim">Simulated only</option></Select>
        <button className="min-h-11 rounded-lg border border-cobalt-600 bg-white px-4 font-semibold text-cobalt-600">Filter</button>
      </form>

      {rows.length === 0 ? (
        <Empty title={q || verdict ? "No reports match" : "No reports yet"}>{q || verdict ? "Try a different search." : "Run a test to issue your first report."}</Empty>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <table className="w-full text-[15px]">
            <thead className="hidden bg-surface text-left text-[13px] text-muted md:table-header-group">
              <tr><th className="px-4 py-3 font-medium">Report</th><th className="px-4 py-3 font-medium">Asset</th><th className="px-4 py-3 font-medium">BMS</th><th className="px-4 py-3 font-medium">Grade</th><th className="px-4 py-3 font-medium">Verdict</th><th className="px-4 py-3 text-right font-medium">Issued</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="grid grid-cols-2 gap-1 px-4 py-3 md:table-row md:p-0 hover:bg-surface/60">
                  <td className="md:px-4 md:py-3"><Link className="font-semibold text-cobalt-600 hover:underline" href={`/reports/${r.id}`}>{r.id}</Link>{r.simulated && <span className="ml-2 text-xs text-muted">sim</span>}</td>
                  <td className="text-right md:px-4 md:py-3 md:text-left">{r.bpan ? <Link className="font-mono text-[13px] hover:underline" href={`/packs/${r.bpan}`}>{r.bpan}</Link> : <span className="font-mono text-[13px]">{r.assetId}</span>}<span className="block text-xs text-muted">{productOf(r.productType).short}</span></td>
                  <td className="text-muted md:px-4 md:py-3">{[r.oem, r.bmsModel].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="text-right font-display font-bold md:px-4 md:py-3 md:text-left">{r.grade}</td>
                  <td className="md:px-4 md:py-3"><VerdictBadge verdict={r.verdict} /></td>
                  <td className="text-right text-sm text-muted tabular-nums md:px-4 md:py-3">{fmtDate(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > PAGE && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pages">
          <span className="text-muted">{(page - 1) * PAGE + 1}–{Math.min(page * PAGE, total)} of {total}</span>
          <span className="flex gap-2">
            {page > 1 && <LinkButton variant="secondary" href={qs(page - 1)}>Previous</LinkButton>}
            {page * PAGE < total && <LinkButton variant="secondary" href={qs(page + 1)}>Next</LinkButton>}
          </span>
        </nav>
      )}
    </>
  );
}
