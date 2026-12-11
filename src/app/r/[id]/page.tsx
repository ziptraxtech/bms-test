import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { REPORT_ID_RE } from "@/lib/ids";
import { PublicShell } from "@/components/PublicShell";
import { ReportSheet } from "@/components/ReportSheet";
import { verifyBytes } from "@/lib/report/sign";
import { reportIsFull } from "@/lib/entitlements";
import { Notice } from "@/components/ui";

// Public page opened from the QR code on a pack or a printed report.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Report ${id}`, robots: { index: false } };
}

export default async function PublicReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!REPORT_ID_RE.test(id)) notFound();
  const report = await prisma.report.findUnique({ where: { id } });
  if (!report) notFound();
  if (!(await reportIsFull(report))) {
    return (
      <PublicShell>
        <Notice>This report hasn&apos;t been published by its owner. Ask them to unlock the full report to share its verified record.</Notice>
      </PublicShell>
    );
  }
  const bin = new Uint8Array(report.bin);
  const genuine = verifyBytes(bin.slice(0, bin.length - 64), bin.slice(bin.length - 64));
  const history = await prisma.report.findMany({
    where: { assetId: report.assetId, productType: report.productType, id: { not: id } }, orderBy: { createdAt: "desc" }, take: 10,
    select: { id: true, verdict: true, createdAt: true },
  });
  return (
    <PublicShell>
      <div className="mb-4">
        {genuine
          ? <Notice>Genuine Zipsure record. The stored report&apos;s Ed25519 signature checks out.</Notice>
          : <Notice tone="fail">The stored report&apos;s signature does not verify. Do not rely on it, and contact Zipsure.</Notice>}
      </div>
      <ReportSheet report={report} history={history} publicView />
    </PublicShell>
  );
}
