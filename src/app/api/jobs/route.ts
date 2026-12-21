import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PlantJobSchema, SiteJobSchema, VehicleJobSchema } from "@/lib/jobs";
import { liveTestAllowance } from "@/lib/entitlements";

/** Queue an on-site test for one of the user's agents. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const body = await req.json();
    if (body?.productType === "vehicle_can") return await createVehicleJob(user, body);
    if (body?.productType === "grid_plant") return await createPlantJob(user, body);
    const j = SiteJobSchema.parse(body);
    const agent = await prisma.agent.findFirst({ where: { id: j.agentId, userId: user.id, revokedAt: null } });
    if (!agent) return NextResponse.json({ error: "That agent is not paired to your account." }, { status: 400 });
    const allow = await liveTestAllowance(user, j.productType);
    if (!allow.canRun) return NextResponse.json({ error: allow.note }, { status: 402 });
    const targets = j.targets.split(",").map((s) => s.trim()).filter(Boolean);
    const job = await prisma.job.create({
      data: {
        userId: user.id, agentId: agent.id, productType: j.productType, assetId: j.assetId, siteName: j.siteName,
        scope: { scope: j.scope, targets },
        inputs: {
          assetId: j.assetId, siteName: j.siteName, oem: j.oem, model: j.model, tester: j.tester || user.name,
          disclosure: j.disclosure, defaultConfig: j.defaultConfig, assetSsid: j.assetSsid, assetBleName: j.assetBleName,
          ocpp: j.ocpp, testerNetwork: j.testerNetwork,
          ...(j.productType === "iot_device" ? { deviceCategory: j.deviceCategory, connectivity: j.connectivity, evidence: j.evidence } : {}),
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

async function createVehicleJob(user: { id: string; role: string; credits: number; name: string; accountType: string }, body: unknown) {
  const v = VehicleJobSchema.parse(body);
  const agent = await prisma.agent.findFirst({ where: { id: v.agentId, userId: user.id, revokedAt: null } });
  if (!agent) return NextResponse.json({ error: "That agent is not paired to your account." }, { status: 400 });
  const allow = await liveTestAllowance(user, "vehicle_can");
  if (!allow.canRun) return NextResponse.json({ error: allow.note }, { status: 402 });
  const job = await prisma.job.create({
    data: {
      userId: user.id, agentId: agent.id, productType: "vehicle_can", assetId: v.assetId, siteName: v.siteName,
      // The agent reads only this block: listen-only capture settings, and whether on-site reads were requested.
      scope: { can: { source: v.source, iface: v.iface, bitrate: v.bitrate, seconds: v.seconds, active: v.active, captureListenOnly: v.captureListenOnly } },
      inputs: {
        assetId: v.assetId, siteName: v.siteName, oem: v.oem, model: v.model, tester: v.tester || user.name,
        vehicleType: v.vehicleType, accessPoint: v.accessPoint, defaultConfig: v.defaultConfig, disclosure: v.disclosure,
      },
    },
  });
  return NextResponse.json({ id: job.id }, { status: 201 });
}

async function createPlantJob(user: { id: string; role: string; credits: number; name: string; accountType: string }, body: unknown) {
  const p = PlantJobSchema.parse(body);
  const agent = await prisma.agent.findFirst({ where: { id: p.agentId, userId: user.id, revokedAt: null } });
  if (!agent) return NextResponse.json({ error: "That agent is not paired to your account." }, { status: 400 });
  const allow = await liveTestAllowance(user, "grid_plant");
  if (!allow.canRun) return NextResponse.json({ error: allow.note }, { status: 402 });
  const job = await prisma.job.create({
    data: {
      userId: user.id, agentId: agent.id, productType: "grid_plant", assetId: p.assetId, siteName: p.siteName,
      // The agent reads only this block: where to listen and for how long. It never transmits.
      scope: { plant: { source: p.source, iface: p.iface, seconds: p.seconds } },
      inputs: {
        assetId: p.assetId, siteName: p.siteName, oem: p.oem, model: p.model, tester: p.tester || user.name, plantType: p.plantType,
        capacityMw: p.capacityMw, authorisedMasters: p.authorisedMasters, knownAssets: p.knownAssets, governance: p.governance,
      },
    },
  });
  return NextResponse.json({ id: job.id }, { status: 201 });
}
