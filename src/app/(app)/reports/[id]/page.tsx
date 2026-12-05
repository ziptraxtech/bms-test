import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ReportSheet } from "@/components/ReportSheet";
import { Notice } from "@/components/ui";

export const metadata = { title: "Report" };

export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ issued?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { issued } = await searchParams;
  const report = await prisma.report.findUnique({ where: { id } });
  if (!report || (report.userId !== user.id && user.role !== "ADMIN")) notFound();
  const history = await prisma.report.findMany({
    where: { assetId: report.assetId, productType: report.productType, id: { not: report.id } }, orderBy: { createdAt: "desc" }, take: 10,
    select: { id: true, verdict: true, createdAt: true },
  });
  return (
    <>
      <Link href="/reports" className="no-print mb-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-cobalt-600"><ChevronLeft size={16} aria-hidden /> All reports</Link>
      {issued && <div className="no-print mb-4"><Notice>Report issued and signed. Print the QR on the pack label or hand over the BIN file.</Notice></div>}
      <ReportSheet report={report} history={history} />
    </>
  );
}
