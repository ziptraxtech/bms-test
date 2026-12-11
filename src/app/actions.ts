"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession, destroySession, requireAdmin, requireUser } from "@/lib/auth";
import { grantAnnualPlan, grantCredits } from "@/lib/credits";

export type FormState = { error?: string; ok?: string } | undefined;

const SignupSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(10, "Use at least 10 characters").max(200),
});

/** Email + password account. The mobile number and EV details are collected next, on /onboarding. */
export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = SignupSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, email, password } = parsed.data;
  if (await prisma.user.findUnique({ where: { email } })) return { error: "An account with this email already exists. Sign in instead." };
  const user = await prisma.user.create({ data: { name, email, passwordHash: await bcrypt.hash(password, 12) } });
  await createSession(user.id);
  redirect("/onboarding");
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  // Same message and similar timing whether or not the account exists.
  dummyHash ??= await bcrypt.hash("zipsure-timing-dummy", 12);
  const ok = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
  if (!user?.passwordHash || !ok) return { error: "Email or password is incorrect." };
  await createSession(user.id);
  const next = String(fd.get("next") || "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}
let dummyHash: string | undefined;

export async function logout() {
  await destroySession();
  redirect("/sign-in");
}

export async function adminGrant(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const userId = String(fd.get("userId") || "");
  const amount = Number(fd.get("amount"));
  try {
    await grantCredits(userId, amount, admin.id);
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/admin");
  return { ok: `Added ${amount} credits.` };
}

export async function adminSetRole(fd: FormData) {
  const admin = await requireAdmin();
  const userId = String(fd.get("userId"));
  if (userId === admin.id) return;
  await prisma.user.update({ where: { id: userId }, data: { role: fd.get("role") === "ADMIN" ? "ADMIN" : "USER" } });
  revalidatePath("/admin");
}

export async function revokeAgent(fd: FormData) {
  const user = await requireUser();
  await prisma.agent.updateMany({ where: { id: String(fd.get("agentId")), userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  await prisma.job.updateMany({ where: { agentId: String(fd.get("agentId")), userId: user.id, status: "QUEUED" }, data: { status: "CANCELLED", error: "Agent revoked.", finishedAt: new Date() } });
  revalidatePath("/agents");
}

export async function adminGrantPlan(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  try {
    await grantAnnualPlan(String(fd.get("userId") || ""), String(fd.get("planId") || ""), admin.id);
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/admin");
  return { ok: "Plan started." };
}
