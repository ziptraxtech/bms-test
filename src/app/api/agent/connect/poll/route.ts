import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashToken, newAgentToken } from "@/lib/jobs";
import { parseAgentNetwork } from "@/lib/products/agentNetwork";

/**
 * The waiting agent asks whether its request was approved. 202 while waiting; once approved, the agent is created
 * and its token returned, exactly once. The secret never leaves the laptop, so seeing the code or link is not enough
 * to collect the token.
 */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const secret = String(b.secret || "");
  if (!secret.startsWith("zsc_")) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const r = await prisma.agentConnect.findUnique({ where: { secretHash: hashToken(secret) } });
  if (!r) return NextResponse.json({ error: "Unknown request. Run the setup command again." }, { status: 404 });
  if (r.deniedAt) return NextResponse.json({ error: "Declined in the browser." }, { status: 403 });
  if (r.claimedAt) return NextResponse.json({ error: "Already connected. Run the setup command again to connect once more." }, { status: 410 });
  if (!r.approvedAt || !r.userId) {
    if (r.expiresAt < new Date()) return NextResponse.json({ error: "The link expired. Run the setup command again." }, { status: 410 });
    return NextResponse.json({ pending: true }, { status: 202 });
  }

  const token = newAgentToken();
  const userId = r.userId;
  try {
    const agent = await prisma.$transaction(async (tx) => {
      const claimed = await tx.agentConnect.updateMany({ where: { code: r.code, claimedAt: null }, data: { claimedAt: new Date() } });
      if (claimed.count !== 1) throw new Error("claimed");
      return tx.agent.create({
        data: {
          userId, tokenHash: hashToken(token), lastSeenAt: new Date(), name: r.name, platform: r.platform, version: r.version,
          network: (parseAgentNetwork(r.network) ?? undefined) as object | undefined,
        },
      });
    });
    return NextResponse.json({ token, agentId: agent.id, name: agent.name }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Already connected." }, { status: 410 });
  }
}
