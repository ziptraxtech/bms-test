import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashToken, newAgentToken } from "@/lib/jobs";
import { parseAgentNetwork } from "@/lib/products/agentNetwork";

/** The agent exchanges a pairing code for its long-lived token. The token is returned once and stored only as a hash. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const code = String(b.code || "").trim().toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(code)) return NextResponse.json({ error: "Invalid pairing code." }, { status: 400 });

  const token = newAgentToken();
  try {
    const agent = await prisma.$transaction(async (tx) => {
      const used = await tx.pairingCode.updateMany({ where: { code, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (used.count !== 1) throw new Error("expired");
      const pc = await tx.pairingCode.findUniqueOrThrow({ where: { code } });
      return tx.agent.create({
        data: {
          userId: pc.userId, tokenHash: hashToken(token), lastSeenAt: new Date(),
          name: String(b.name || "Zipsure agent").slice(0, 60),
          platform: b.platform ? String(b.platform).slice(0, 80) : null,
          version: b.version ? String(b.version).slice(0, 20) : null,
          network: (parseAgentNetwork(b.network) ?? undefined) as object | undefined,
        },
      });
    });
    return NextResponse.json({ token, agentId: agent.id, name: agent.name }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "This pairing code has expired or was already used. Make a new one in Zipsure → Agents." }, { status: 400 });
  }
}
