"use server";
import { redirect } from "next/navigation";
import { auth, currentUser as clerkCurrentUser } from "@clerk/nextjs/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { isAdminEmail, normalizePhone } from "@/lib/profile";

export type OnboardingState = { error?: string } | undefined;

const Schema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  phone: z.string().trim().min(10, "Enter your mobile number"),
  evBrand: z.string().trim().min(1, "Choose your EV brand"),
  evBrandOther: z.string().trim().max(60).optional(),
  evModel: z.string().trim().min(1, "Enter your EV model").max(80),
  accountType: z.enum(["individual", "business"]).default("individual"),
  organisation: z.string().trim().max(120).optional(),
  gstin: z.string().trim().toUpperCase().max(15).optional()
    .refine((g) => !g || /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/.test(g), "GSTIN should be 15 characters, e.g. 06ABCDE1234F1Z5"),
  consent: z.literal("on", { errorMap: () => ({ message: "Please accept the terms to continue." }) }),
});

/** Creates or updates the CyberSafe account for the signed-in Clerk user, with mobile number and EV details. */
export async function completeOnboarding(_: OnboardingState, fd: FormData): Promise<OnboardingState> {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const cu = await clerkCurrentUser();
  const primary = cu?.primaryEmailAddress;
  if (!cu || !primary) return { error: "Your sign-in has no email address. Add one in your account settings." };
  if (primary.verification?.status !== "verified") return { error: "Verify your email address first, then come back." };
  const email = primary.emailAddress.toLowerCase();

  const parsed = Schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const f = parsed.data;
  const phone = normalizePhone(f.phone);
  if (!phone) return { error: "Enter a 10-digit Indian mobile number, e.g. 98765 43210." };
  const evBrand = f.evBrand === "Other" ? f.evBrandOther?.trim() : f.evBrand;
  if (!evBrand) return { error: "Enter your EV brand." };
  if (f.accountType === "business" && !f.organisation) return { error: "Enter your company name." };

  const phoneVerified = cu.phoneNumbers.some((p) => p.verification?.status === "verified" && normalizePhone(p.phoneNumber) === phone);
  const taken = await prisma.user.findFirst({ where: { phone, NOT: { clerkId: userId } }, select: { id: true } });
  if (taken) return { error: "This mobile number is already linked to another CyberSafe account. Sign in with that account, or use a different number." };

  const data = {
    email, name: f.name, phone, phoneVerified, evBrand, evModel: f.evModel, accountType: f.accountType,
    organisation: f.organisation || null,
    companyName: f.accountType === "business" ? f.organisation || null : null,
    gstin: f.accountType === "business" ? f.gstin || null : null,
    ...(isAdminEmail(email) ? { role: "ADMIN" as const } : {}),
  };

  const existing = await prisma.user.findUnique({ where: { clerkId: userId }, select: { id: true, onboardedAt: true } });
  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data: { ...data, onboardedAt: existing.onboardedAt ?? new Date() } });
    redirect(existing.onboardedAt ? "/dashboard" : "/tests/new");
  }
  // An account from before Clerk (same email) is linked rather than duplicated, keeping its reports and credits.
  const legacy = await prisma.user.findUnique({ where: { email }, select: { id: true, clerkId: true } });
  if (legacy && legacy.clerkId !== userId && !legacy.clerkId.startsWith("legacy_")) {
    return { error: "This email is already linked to another sign-in. Contact support@zipsureai.com." };
  }
  if (legacy) await prisma.user.update({ where: { id: legacy.id }, data: { ...data, clerkId: userId, onboardedAt: new Date() } });
  else await prisma.user.create({ data: { ...data, clerkId: userId, onboardedAt: new Date() } });
  redirect("/tests/new");
}
