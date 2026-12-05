import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { fulfilOrder } from "@/lib/credits";
import { verifyWebhookSignature } from "@/lib/razorpay";

// Configure in Razorpay Dashboard → Webhooks: URL /api/webhooks/razorpay, events payment.captured and payment.failed.
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature") || "")) {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  const evt = JSON.parse(raw);
  const payment = evt?.payload?.payment?.entity;
  if (!payment?.order_id) return NextResponse.json({ ok: true });
  if (evt.event === "payment.captured" || evt.event === "order.paid") {
    await fulfilOrder(payment.order_id, payment.id).catch(() => null);
  } else if (evt.event === "payment.failed") {
    await prisma.order.updateMany({ where: { razorpayOrderId: payment.order_id, status: "CREATED" }, data: { status: "FAILED" } });
  }
  return NextResponse.json({ ok: true });
}
