import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, FileText } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ReportSheet } from "@/components/ReportSheet";
import { LinkButton, Notice } from "@/components/ui";
import { reportIsFull } from "@/lib/entitlements";
import { auditPrice, rupees } from "@/lib/plans";

export const metadata = { title: "Report" };

export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ issued?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { issued } = await searchParams;
  const report = await prisma.report.findUnique({ where: { id } });
  if (!report || (report.userId !== user.id && user.role !== "ADMIN")) notFound();
  const [full, owner] = await Promise.all([
    reportIsFull(report, user),
    prisma.user.findUnique({ where: { id: report.userId }, select: { accountType: true } }),
  ]);
  const history = await prisma.report.findMany({
    where: { assetId: report.assetId, productType: report.productType, id: { not: report.id } }, orderBy: { createdAt: "desc" }, take: 10,
    select: { id: true, verdict: true, createdAt: true },
  });
  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/reports" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-cobalt-600"><ChevronLeft size={16} aria-hidden /> All reports</Link>
        <LinkButton href={`/reports/${report.id}/audit`}><FileText size={18} aria-hidden /> {full ? "Audit report" : "Unlock full report"}</LinkButton>
      </div>
      {issued && <div className="no-print mb-4"><Notice>{full ? "Report issued and signed. Print the QR on the pack label or hand over the signed file." : "Free wireless test complete. The verdict and wireless findings are below; unlock the full report and audit when you need it."}</Notice></div>}
      <ReportSheet report={report} history={history} limited={!full} unlockPrice={rupees(auditPrice(owner?.accountType))} />
    </>
  );
}
