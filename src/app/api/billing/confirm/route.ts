import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fulfilOrder } from "@/lib/credits";
import { verifyCheckoutSignature } from "@/lib/razorpay";

/** Called by the browser after Razorpay Checkout succeeds. The webhook is the backstop. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const orderId = String(b.razorpay_order_id || ""), paymentId = String(b.razorpay_payment_id || ""), sig = String(b.razorpay_signature || "");
  const order = await prisma.order.findUnique({ where: { razorpayOrderId: orderId } });
  if (!order || order.userId !== user.id) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (!verifyCheckoutSignature(orderId, paymentId, sig)) return NextResponse.json({ error: "Payment signature did not verify." }, { status: 400 });
  await fulfilOrder(orderId, paymentId);
  return NextResponse.json({ ok: true, kind: order.kind, credits: order.credits, reportId: order.reportId });
}
