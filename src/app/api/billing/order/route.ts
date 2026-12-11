import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { annualById, auditPrice, planById } from "@/lib/plans";
import { createOrder, razorpayEnabled } from "@/lib/razorpay";

/** Body: {kind: "credits", planId} | {kind: "annual", planId} | {kind: "audit", reportId} */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!razorpayEnabled()) return NextResponse.json({ error: "Online payment is not configured yet. Contact Zipsure for an invoice." }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  const kind = b.kind === "annual" || b.kind === "audit" ? b.kind : "credits";

  let planId = "", credits = 0, amount = 0, description = "", reportId: string | null = null;
  if (kind === "audit") {
    const report = await prisma.report.findUnique({ where: { id: String(b.reportId || "") }, select: { id: true, userId: true, tier: true, user: { select: { accountType: true } } } });
    if (!report || (report.userId !== user.id && user.role !== "ADMIN")) return NextResponse.json({ error: "Report not found." }, { status: 404 });
    planId = "audit"; amount = auditPrice(report.user.accountType); reportId = report.id;
    description = report.tier === "free" ? `Full report + audit for ${report.id}` : `Audit report for ${report.id}`;
  } else {
    const plan = kind === "annual" ? annualById(String(b.planId)) : planById(String(b.planId));
    if (!plan) return NextResponse.json({ error: "Unknown plan." }, { status: 400 });
    const acct = await prisma.user.findUnique({ where: { id: user.id }, select: { accountType: true } });
    if (kind === "annual" && acct?.accountType !== "business") return NextResponse.json({ error: "Annual plans are for business accounts. Individuals test free each month and unlock single reports." }, { status: 400 });
    planId = plan.id; credits = plan.credits; amount = plan.pricePaise;
    description = kind === "annual" ? `${plan.name} · 1 year · ${plan.credits} tests` : `${plan.name} · ${plan.credits} test credits`;
  }

  const order = await createOrder(amount, `zs_${user.id.slice(-8)}_${Date.now()}`, { userId: user.id, kind, planId, ...(reportId ? { reportId } : {}) });
  await prisma.order.create({ data: { userId: user.id, kind, planId, reportId, credits, amountPaise: amount, razorpayOrderId: order.id } });
  return NextResponse.json({
    keyId: process.env.RAZORPAY_KEY_ID, orderId: order.id, amount: order.amount, currency: order.currency,
    name: "ZipsureAI CyberSafe", description, prefill: { name: user.name, email: user.email },
  });
}
