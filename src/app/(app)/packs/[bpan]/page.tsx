import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { BPAN_RE } from "@/lib/ids";
import { Card, Empty, GradeTile, PageHeader, VerdictBadge, fmtDate } from "@/components/ui";

export const metadata = { title: "Battery Aadhaar record" };

export default async function PackPage({ params }: { params: Promise<{ bpan: string }> }) {
  const user = await requireUser();
  const { bpan } = await params;
  if (!BPAN_RE.test(bpan)) notFound();
  const reports = await prisma.report.findMany({
    where: { bpan, ...(user.role === "ADMIN" ? {} : { userId: user.id }) }, orderBy: { createdAt: "desc" },
    select: { id: true, verdict: true, grade: true, simulated: true, createdAt: true, bmsModel: true, uniformity: true, tester: true },
  });
  const latest = reports.find((r) => !r.simulated) ?? reports[0];

  return (
    <>
      <PageHeader title="Battery Aadhaar record" subtitle={<span className="font-mono text-ink">{bpan}</span>} />
      {!latest ? <Empty title="No reports for this pack yet" /> : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <Card title="Current standing">
            <div className="flex items-center gap-4"><GradeTile grade={latest.grade} size={64} /><div><VerdictBadge verdict={latest.verdict} size="lg" /><p className="mt-1 text-sm text-muted">from {latest.id}</p></div></div>
            <dl className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[15px]">
              <dt className="text-muted">BMS</dt><dd>{latest.bmsModel || "—"}</dd>
              <dt className="text-muted">Uniformity</dt><dd>{latest.uniformity ?? "—"}/100</dd>
              <dt className="text-muted">Reports</dt><dd>{reports.length}</dd>
            </dl>
          </Card>
          <Card title="History">
            <ol className="relative ml-2 space-y-5 border-l-2 border-line pl-6">
              {reports.map((r) => (
                <li key={r.id} className="relative">
                  <span className={`absolute -left-[31px] top-1 h-3.5 w-3.5 rounded-full ring-4 ring-white ${r.verdict === "FIT" ? "bg-cobalt-600" : r.verdict === "CONDITIONAL" ? "bg-warn" : "bg-fail"}`} />
                  <p className="text-sm text-muted">{fmtDate(r.createdAt)}{r.simulated && " · simulated"}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2"><Link className="font-semibold text-cobalt-600 hover:underline" href={`/reports/${r.id}`}>{r.id}</Link><VerdictBadge verdict={r.verdict} /><span className="text-sm text-muted">grade {r.grade} · {r.tester}</span></p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
    </>
  );
}
