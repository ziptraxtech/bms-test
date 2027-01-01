import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashToken } from "@/lib/jobs";
import { appServer } from "@/lib/install";
import { CONNECT_POLL_SECONDS, CONNECT_TTL_MS, newConnectCode, newConnectSecret } from "@/lib/connect";
import { parseAgentNetwork } from "@/lib/products/agentNetwork";

/** A new agent asks to join an account. It gets a code to show, a link to open, and a secret to poll with. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const secret = newConnectSecret();
  const code = newConnectCode();
  // Old requests are no use to anyone; clearing them here keeps the table small without a cron job.
  await prisma.agentConnect.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 24 * 3600 * 1000) } } });
  await prisma.agentConnect.create({
    data: {
      code, secretHash: hashToken(secret), expiresAt: new Date(Date.now() + CONNECT_TTL_MS),
      name: String(b.name || "Zipsure agent").slice(0, 60),
      platform: b.platform ? String(b.platform).slice(0, 80) : null,
      version: b.version ? String(b.version).slice(0, 20) : null,
      network: (parseAgentNetwork(b.network) ?? undefined) as object | undefined,
    },
  });
  return NextResponse.json({
    code, secret, url: `${appServer()}/connect/${code}`, expiresIn: CONNECT_TTL_MS / 1000, interval: CONNECT_POLL_SECONDS,
  }, { status: 201 });
}
