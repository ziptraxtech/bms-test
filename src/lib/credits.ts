import "server-only";
import { prisma } from "./db";
import { planById } from "./plans";

/** Marks an order paid and adds its credits exactly once (safe to call from both checkout and webhook). */
export async function fulfilOrder(razorpayOrderId: string, paymentId: string) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { razorpayOrderId } });
    if (!order) throw new Error("Unknown order");
    if (order.status === "PAID") return order;
    const updated = await tx.order.updateMany({
      where: { id: order.id, status: "CREATED" },
      data: { status: "PAID", razorpayPaymentId: paymentId, paidAt: new Date() },
    });
    if (updated.count === 1) {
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
