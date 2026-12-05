import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { newPairingCode } from "@/lib/jobs";

/** A signed-in user asks for a code to type into a new agent. Valid for 10 minutes, once. */
export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const code = newPairingCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await prisma.pairingCode.create({ data: { code, userId: user.id, expiresAt } });
  return NextResponse.json({ code, expiresAt });
}
