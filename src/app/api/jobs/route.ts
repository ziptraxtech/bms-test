import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SiteJobSchema } from "@/lib/jobs";

/** Queue an on-site test for one of the user's agents. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const j = SiteJobSchema.parse(await req.json());
    const agent = await prisma.agent.findFirst({ where: { id: j.agentId, userId: user.id, revokedAt: null } });
    if (!agent) return NextResponse.json({ error: "That agent is not paired to your account." }, { status: 400 });
    if (user.role !== "ADMIN" && user.credits < 1) return NextResponse.json({ error: "No live-test credits left. Buy a plan under Plans & credits." }, { status: 402 });
    const targets = j.targets.split(",").map((s) => s.trim()).filter(Boolean);
    const job = await prisma.job.create({
      data: {
        userId: user.id, agentId: agent.id, productType: j.productType, assetId: j.assetId, siteName: j.siteName,
        scope: { scope: j.scope, targets },
        inputs: {
          assetId: j.assetId, siteName: j.siteName, oem: j.oem, model: j.model, tester: j.tester || user.name,
          disclosure: j.disclosure, defaultConfig: j.defaultConfig, assetSsid: j.assetSsid, assetBleName: j.assetBleName,
          ocpp: j.ocpp, testerNetwork: j.testerNetwork,
        },
      },
    });
    return NextResponse.json({ id: job.id }, { status: 201 });
  } catch (e) {
    if (e instanceof ZodError) return NextResponse.json({ error: e.issues[0]?.message ?? "Check the form." }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Could not queue the test." }, { status: 500 });
  }
}
