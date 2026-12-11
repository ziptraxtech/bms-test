import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, FileLock2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildAudit, type AuditInput } from "@/lib/audit";
import { canViewAudit } from "@/lib/entitlements";
import { ANNUAL_PLANS, auditPrice, rupees } from "@/lib/plans";
import { razorpayEnabled } from "@/lib/razorpay";
import type { TestResult } from "@/lib/bms/types";
import { AuditDocument, SeverityBadge } from "@/components/AuditDocument";
import { CheckoutButton } from "@/components/CheckoutButton";
import { PrintButton } from "@/components/PrintButton";
import { Card, LinkButton, Notice } from "@/components/ui";

export const metadata = { title: "Audit report" };

export default async function AuditPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const report = await prisma.report.findUnique({ where: { id } });
  if (!report || (report.userId !== user.id && user.role !== "ADMIN")) notFound();
  const owner = await prisma.user.findUnique({ where: { id: report.userId }, select: { name: true, companyName: true, organisation: true, accountType: true } });
  const business = owner?.accountType === "business";
  const price = rupees(auditPrice(owner?.accountType));

  const input: AuditInput = { ...report, tests: report.tests as unknown as TestResult[] };
  const audit = buildAudit(input);
  const access = await canViewAudit(user, report.id);

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href={`/reports/${id}`} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-cobalt-600"><ChevronLeft size={16} aria-hidden /> Test report</Link>
        {access.ok && <PrintButton />}
      </div>
      {access.ok ? (
        <AuditDocument r={input} a={audit} account={{ name: owner?.name ?? "", company: owner?.companyName || owner?.organisation || null }} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Card title="What the audit report adds">
            <p className="text-[15px]">The test report shows pass or fail per check. The audit report turns it into a document you can hand to a client, insurer or auditor:</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px]">
              <li>executive summary and overall risk rating</li>
              <li>every finding mapped to the standards and protocols it relates to ({audit.coverage.map((c) => c.standard.name).slice(0, 4).join(", ")}{audit.coverage.length > 4 ? " and more" : ""})</li>
              <li>severity per finding and a prioritised remediation plan</li>
              <li>scope, method and the signed evidence behind it, ready to save as PDF</li>
            </ul>
            <div className="mt-4 rounded-xl border border-dashed border-line bg-surface p-4">
              <p className="text-sm text-muted">Preview for this report</p>
              <p className="mt-1 font-display text-2xl font-bold">{audit.risk} risk</p>
              <div className="mt-2 flex flex-wrap gap-2">{(["Critical", "High", "Medium"] as const).map((s) => <span key={s} className="inline-flex items-center gap-1.5 text-sm"><SeverityBadge s={s} /> {audit.counts[s]}</span>)}</div>
            </div>
          </Card>
          <Card title={report.tier === "free" ? "Unlock the full report" : "Unlock the audit report"}>
            <div className="flex items-center gap-3"><FileLock2 className="text-cobalt-600" aria-hidden /><p className="font-display text-3xl font-bold">{price}</p></div>
            <p className="mt-1 text-sm text-muted">One-time, this report only · excl. GST</p>
            {report.tier === "free" && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px]">
                <li>results and measured data for every check, not only the wireless ones</li>
                <li>signed report file and a public QR record to share</li>
                <li>the standards-mapped audit report with fixes</li>
              </ul>
            )}
            <div className="mt-4">
              {razorpayEnabled() ? <CheckoutButton purchase={{ kind: "audit", reportId: report.id }} label={`Unlock for ${price}`} primary />
                : <Notice tone="warn">Online payment is not configured. Contact Zipsure to unlock it by invoice.</Notice>}
            </div>
            {business && <>
              <p className="mt-6 text-[15px]">Or include audit reports with every test on an annual plan, from {rupees(Math.min(...ANNUAL_PLANS.map((p) => p.pricePaise)))} a year.</p>
              <LinkButton href="/billing#annual" variant="secondary" className="mt-3 w-full">See annual plans</LinkButton>
            </>}
          </Card>
        </div>
      )}
    </>
  );
}
