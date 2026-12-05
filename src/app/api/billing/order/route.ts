import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { planById } from "@/lib/plans";
import { createOrder, razorpayEnabled } from "@/lib/razorpay";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!razorpayEnabled()) return NextResponse.json({ error: "Online payment is not configured yet. Contact Zipsure for an invoice." }, { status: 503 });
  const { planId } = await req.json().catch(() => ({}));
  const plan = planById(String(planId));
  if (!plan) return NextResponse.json({ error: "Unknown plan." }, { status: 400 });

  const order = await createOrder(plan.pricePaise, `zs_${user.id.slice(-8)}_${Date.now()}`, { userId: user.id, planId: plan.id });
  await prisma.order.create({
    data: { userId: user.id, planId: plan.id, credits: plan.credits, amountPaise: plan.pricePaise, razorpayOrderId: order.id },
  });
  return NextResponse.json({
    keyId: process.env.RAZORPAY_KEY_ID, orderId: order.id, amount: order.amount, currency: order.currency,
    name: "Zipsure AI", description: `${plan.name} · ${plan.credits} test credits`,
    prefill: { name: user.name, email: user.email },
  });
}
