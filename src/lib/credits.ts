import "server-only";
import { prisma } from "./db";
import { annualById, planById, renewalWindow } from "./plans";

/** Marks an order paid and delivers it exactly once (safe to call from both checkout and webhook):
 *  credits → adds credits; annual → starts or extends the plan and adds its credits; audit → unlocks one audit report. */
export async function fulfilOrder(razorpayOrderId: string, paymentId: string) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { razorpayOrderId } });
    if (!order) throw new Error("Unknown order");
    if (order.status === "PAID") return order;
    const updated = await tx.order.updateMany({
      where: { id: order.id, status: "CREATED" },
      data: { status: "PAID", razorpayPaymentId: paymentId, paidAt: new Date() },
    });
    if (updated.count !== 1) return order;

    if (order.kind === "audit" && order.reportId) {
      await tx.auditUnlock.upsert({
        where: { userId_reportId: { userId: order.userId, reportId: order.reportId } },
        update: {}, create: { userId: order.userId, reportId: order.reportId, orderId: order.id },
      });
      return order;
    }
    if (order.kind === "annual") {
      const last = await tx.subscription.findFirst({ where: { userId: order.userId, status: "ACTIVE" }, orderBy: { endsAt: "desc" } });
      const w = renewalWindow(new Date(), last?.endsAt ?? null);
      await tx.subscription.create({ data: { userId: order.userId, planId: order.planId, startsAt: w.startsAt, endsAt: w.endsAt, orderId: order.id } });
    }
    if (order.credits > 0) {
      await tx.user.update({ where: { id: order.userId }, data: { credits: { increment: order.credits } } });
      await tx.creditEntry.create({ data: { userId: order.userId, delta: order.credits, reason: "PURCHASE", ref: order.id } });
    }
    return order;
  });
}

export async function grantCredits(userId: string, planOrAmount: string | number, adminId: string) {
  const n = typeof planOrAmount === "number" ? planOrAmount : planById(planOrAmount)?.credits ?? 0;
  if (!n || n < 1 || n > 10000) throw new Error("Invalid credit amount");
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { credits: { increment: n } } }),
    prisma.creditEntry.create({ data: { userId, delta: n, reason: "ADMIN_GRANT", ref: adminId } }),
  ]);
}

/** For B2B customers paying by invoice: start or extend an annual plan and add its credits. */
export async function grantAnnualPlan(userId: string, planId: string, adminId: string) {
  const plan = annualById(planId);
  if (!plan) throw new Error("Unknown plan");
  await prisma.$transaction(async (tx) => {
    const last = await tx.subscription.findFirst({ where: { userId, status: "ACTIVE" }, orderBy: { endsAt: "desc" } });
    const w = renewalWindow(new Date(), last?.endsAt ?? null);
    await tx.subscription.create({ data: { userId, planId, startsAt: w.startsAt, endsAt: w.endsAt } });
    await tx.user.update({ where: { id: userId }, data: { credits: { increment: plan.credits } } });
    await tx.creditEntry.create({ data: { userId, delta: plan.credits, reason: "ADMIN_GRANT", ref: `${adminId}:${planId}` } });
  });
}
