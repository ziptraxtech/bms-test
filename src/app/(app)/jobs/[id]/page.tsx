import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { productOf } from "@/lib/products";
import { JobStatus } from "@/components/JobStatus";
import { Card, PageHeader, fmtDate } from "@/components/ui";

export const metadata = { title: "On-site test" };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const job = await prisma.job.findUnique({ where: { id }, include: { agent: { select: { name: true, lastSeenAt: true } } } });
  if (!job || (job.userId !== user.id && user.role !== "ADMIN")) notFound();
  const scope = job.scope as { scope?: string; targets?: string[]; can?: { source: string; iface: string; bitrate: number; seconds: number; active: boolean } };
  const p = productOf(job.productType);

  return (
    <>
      <PageHeader title={`${p.short} · ${job.assetId}`} subtitle={`${job.siteName} · queued ${fmtDate(job.createdAt)}`} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card title="Progress">
          <JobStatus id={job.id} initial={{ status: job.status, error: job.error, reportId: job.reportId, agentLastSeen: job.agent.lastSeenAt?.toISOString() ?? null }} />
        </Card>
        <Card title="Test details">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[15px]">
            <dt className="text-muted">Agent</dt><dd>{job.agent.name}</dd>
            {scope.can ? <>
              <dt className="text-muted">CAN</dt><dd className="font-mono text-[13px]">{scope.can.source === "file" ? "imported capture" : `${scope.can.iface}, ${scope.can.seconds} s`} · {scope.can.bitrate / 1000} kbit/s · listen-only</dd>
              <dt className="text-muted">Diagnostics</dt><dd>{scope.can.active ? "On-site read-only requests, after a second confirmation" : "None"}</dd>
            </> : <>
              <dt className="text-muted">Scope</dt><dd className="font-mono text-[13px]">{scope.scope}</dd>
              <dt className="text-muted">Targets</dt><dd className="font-mono text-[13px]">{scope.targets?.join(", ") || "none named"}</dd>
            </>}
            <dt className="text-muted">Checks</dt><dd>{p.tests.length} · {p.standard}</dd>
          </dl>
        </Card>
      </div>
    </>
  );
}
