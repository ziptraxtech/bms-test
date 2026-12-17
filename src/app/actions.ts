"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth";
import { grantAnnualPlan, grantCredits } from "@/lib/credits";

export type FormState = { error?: string; ok?: string } | undefined;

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
