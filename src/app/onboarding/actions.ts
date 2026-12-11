"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { accountForSession } from "@/lib/auth";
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

/** Completes (or edits) the signed-in account's profile: mobile number, EV details and account type. */
export async function completeOnboarding(_: OnboardingState, fd: FormData): Promise<OnboardingState> {
  const { user } = await accountForSession();
  if (!user) redirect("/sign-in");

  const parsed = Schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const f = parsed.data;
  const phone = normalizePhone(f.phone);
  if (!phone) return { error: "Enter a 10-digit Indian mobile number, e.g. 98765 43210." };
  const evBrand = f.evBrand === "Other" ? f.evBrandOther?.trim() : f.evBrand;
  if (!evBrand) return { error: "Enter your EV brand." };
  if (f.accountType === "business" && !f.organisation) return { error: "Enter your company name." };

  const taken = await prisma.user.findFirst({ where: { phone, NOT: { id: user.id } }, select: { id: true } });
  if (taken) return { error: "This mobile number is already linked to another CyberSafe account. Sign in with that account, or use a different number." };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      name: f.name, phone, evBrand, evModel: f.evModel, accountType: f.accountType,
      // The number isn't confirmed by SMS yet (that arrives with Clerk), so a changed number is unverified.
      phoneVerified: phone === user.phone ? user.phoneVerified : false,
      organisation: f.organisation || null,
      companyName: f.accountType === "business" ? f.organisation || null : null,
      gstin: f.accountType === "business" ? f.gstin || null : null,
      onboardedAt: user.onboardedAt ?? new Date(),
      ...(isAdminEmail(user.email) ? { role: "ADMIN" as const } : {}),
    },
  });
  redirect(user.onboardedAt ? "/dashboard" : "/tests/new");
}
