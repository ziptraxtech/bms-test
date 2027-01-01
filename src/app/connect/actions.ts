"use server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { normaliseCode, validCode } from "@/lib/connect";

/** The signed-in user approves (or turns down) a laptop waiting on /connect/<code>. */
export async function answerConnect(fd: FormData) {
  const user = await requireUser();
  const code = normaliseCode(String(fd.get("code") || ""));
  if (!validCode(code)) redirect("/agents");
  const now = new Date();
  const open = { code, approvedAt: null, deniedAt: null, expiresAt: { gt: now } };
  if (fd.get("answer") === "connect") {
    await prisma.agentConnect.updateMany({ where: open, data: { userId: user.id, approvedAt: now } });
  } else {
    await prisma.agentConnect.updateMany({ where: open, data: { userId: user.id, deniedAt: now } });
  }
  redirect(`/connect/${code}`);
}
