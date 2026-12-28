import { NextResponse } from "next/server";
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { prisma } from "@/lib/db";
import { normalizePhone } from "@/lib/profile";

// Keeps the Neon copy of email / verified phone in step with Clerk, and anonymises deleted users while keeping
// their issued reports (which other people may hold QR codes for). Signing secret: CLERK_WEBHOOK_SIGNING_SECRET.
// Subscribe to user.updated and user.deleted in the Clerk dashboard, pointing at <APP_URL>/api/webhooks/clerk.

interface ClerkUserData {
  id: string;
  primary_email_address_id: string | null;
  email_addresses: { id: string; email_address: string; verification: { status: string } | null }[];
  phone_numbers: { phone_number: string; verification: { status: string } | null }[];
}

export async function POST(req: Request) {
  let evt;
  try {
    evt = await verifyWebhook(req as Parameters<typeof verifyWebhook>[0]);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (evt.type === "user.updated") {
    const d = evt.data as unknown as ClerkUserData;
    const user = await prisma.user.findUnique({ where: { clerkId: d.id }, select: { id: true, phone: true } });
    if (!user) return NextResponse.json({ ok: true, skipped: "not onboarded" });
    const primary = d.email_addresses.find((e) => e.id === d.primary_email_address_id);
    const verifiedPhones = d.phone_numbers.filter((p) => p.verification?.status === "verified").map((p) => normalizePhone(p.phone_number));
    await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(primary?.verification?.status === "verified" ? { email: primary.email_address.toLowerCase() } : {}),
        phoneVerified: !!user.phone && verifiedPhones.includes(user.phone),
      },
    }).catch(() => undefined); // e.g. the new email already belongs to another account: keep the old one
  }

  if (evt.type === "user.deleted" && evt.data.id) {
    const user = await prisma.user.findUnique({ where: { clerkId: evt.data.id }, select: { id: true } });
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { clerkId: `deleted_${user.id}`, email: `deleted+${user.id}@invalid.zipsureai.com`, name: "Deleted user", phone: null, phoneVerified: false, organisation: null, companyName: null, gstin: null, evBrand: null, evModel: null },
      });
      await prisma.agent.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
  }
  return NextResponse.json({ ok: true });
}
