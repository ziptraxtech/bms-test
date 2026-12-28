import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { agentFromRequest } from "@/lib/jobs";
import { parseAgentNetwork } from "@/lib/products/agentNetwork";

/** The agent polls here. It gets its oldest queued job (now RUNNING), or {} when there is nothing to do. */
export async function POST(req: Request) {
  const agent = await agentFromRequest(req);
  if (!agent) return NextResponse.json({ error: "Agent not paired or revoked." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  // Version and network change rarely; write only when they do (polls arrive every 10 s).
  const network = parseAgentNetwork(b.network);
  const data: { version?: string; network?: object } = {};
  if (b.version && b.version !== agent.version) data.version = String(b.version).slice(0, 20);
  if (network && JSON.stringify(network) !== JSON.stringify(agent.network)) data.network = network;
  if (Object.keys(data).length) await prisma.agent.update({ where: { id: agent.id }, data });

  // Jobs left RUNNING for over 30 minutes (agent crashed) are failed so they don't block the queue.
  await prisma.job.updateMany({
    where: { agentId: agent.id, status: "RUNNING", startedAt: { lt: new Date(Date.now() - 30 * 60 * 1000) } },
    data: { status: "FAILED", error: "The agent stopped responding during the test.", finishedAt: new Date() },
  });

  const job = await prisma.job.findFirst({ where: { agentId: agent.id, status: "QUEUED" }, orderBy: { createdAt: "asc" } });
  if (!job) return NextResponse.json({});
  const claimed = await prisma.job.updateMany({ where: { id: job.id, status: "QUEUED" }, data: { status: "RUNNING", startedAt: new Date() } });
  if (claimed.count !== 1) return NextResponse.json({});
  return NextResponse.json({ id: job.id, productType: job.productType, assetId: job.assetId, siteName: job.siteName, scope: job.scope });
}
