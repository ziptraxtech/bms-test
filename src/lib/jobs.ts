import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "./db";
import { evaluateCharger } from "./products/charger";
import { evaluateBess } from "./products/bess";
import { scopeError, isPrivateIpv4 } from "./products/scope";
import type { SiteInputs, SiteObservations } from "./products/site";
import { createSignedReport, NoCreditsError } from "./report/issue";

const text = (max: number) => z.string().trim().max(max).default("");

export const SiteJobSchema = z.object({
  productType: z.enum(["ev_charger", "bess_ems"]),
  agentId: z.string().min(1, "Choose an agent"),
  assetId: z.string().trim().min(3, "Enter the asset's serial number or ID").max(64),
  siteName: z.string().trim().min(2, "Enter the site name").max(120),
  scope: z.string().trim().max(600).superRefine((s, ctx) => { const e = scopeError(s); if (e) ctx.addIssue({ code: "custom", message: e }); }),
  targets: z.string().trim().max(600).default("").superRefine((s, ctx) => {
    for (const ip of s.split(",").map((x) => x.trim()).filter(Boolean)) if (!isPrivateIpv4(ip)) ctx.addIssue({ code: "custom", message: `Target "${ip}" must be a private IPv4 address.` });
  }),
  oem: text(80), model: text(80), tester: text(80),
  assetSsid: text(64), assetBleName: text(64),
  defaultConfig: z.boolean(),
  authorised: z.literal(true, { errorMap: () => ({ message: "Testing needs the site owner's written authorization" }) }),
  disclosure: z.object({ chipset: text(120), profiles: text(120), services: text(400), pairingMethod: text(120), commands: text(2000) }),
  ocpp: z.object({ transport: z.enum(["wss", "ws", "unknown"]), securityProfile: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).nullable() }).optional(),
  testerNetwork: z.enum(["ot", "it_or_guest"]).optional(),
});

const port = z.number().int().min(1).max(65535);
const s = (n: number) => z.string().max(n);
export const ObservationsSchema = z.object({
  agent: z.object({ version: s(32), platform: s(80) }),
  simulated: z.boolean(),
  startedAt: s(40), finishedAt: s(40), scope: s(600),
  targets: z.array(s(40)).max(64),
  wifi: z.object({ supported: z.boolean(), networks: z.array(z.object({ ssid: s(64), security: s(64), bssid: s(32).optional(), signal: z.number().optional() })).max(200) }),
  ble: z.object({ supported: z.boolean(), devices: z.array(z.object({ name: s(64), address: s(64), rssi: z.number().optional() })).max(200) }),
  hosts: z.array(z.object({
    ip: s(40), isTarget: z.boolean(),
    openPorts: z.array(z.object({ port, service: s(40), banner: s(200).optional() })).max(64),
    http: z.array(z.object({ port, tls: z.boolean(), status: z.number().int().nullable(), server: s(120).optional(), title: s(200).optional(),
      loginForm: z.boolean(), basicAuth: z.boolean(), redirectsToHttps: z.boolean(), error: s(200).optional() })).max(16),
    tls: z.array(z.object({ port, version: s(20).optional(), certExpired: z.boolean().optional(), selfSigned: z.boolean().optional(), legacyAccepted: z.boolean().optional(), error: s(200).optional() })).max(16),
    modbus: z.object({ port, reachable: z.boolean(), readOk: z.boolean(), deviceId: s(120).optional(), exceptionCode: z.number().int().optional() }).nullable(),
    mqtt: z.array(z.object({ port, tls: z.boolean(), anonymousAccepted: z.boolean(), returnCode: z.number().int().optional() })).max(4),
  })).max(256),
  errors: z.array(s(300)).max(50),
});

/* ---------- agent tokens and pairing ---------- */
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const newAgentToken = () => "zsa_" + randomBytes(32).toString("base64url");
export function newPairingCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(8), (b) => A[b % A.length]).join("");
}

export async function agentFromRequest(req: Request) {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!token.startsWith("zsa_")) return null;
  const agent = await prisma.agent.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: { select: { id: true, role: true, name: true, credits: true } } } });
  if (!agent || agent.revokedAt) return null;
  await prisma.agent.update({ where: { id: agent.id }, data: { lastSeenAt: new Date() } });
  return agent;
}

/** Summary kept on the report for display: no banners or raw pages, just what each check looked at. */
function findings(o: SiteObservations) {
  return {
    agent: o.agent, scope: o.scope, startedAt: o.startedAt, finishedAt: o.finishedAt,
    wifi: o.wifi.networks.slice(0, 30), ble: o.ble.devices.slice(0, 30),
    hosts: o.hosts.filter((h) => h.openPorts.length).slice(0, 60).map((h) => ({
      ip: h.ip, isTarget: h.isTarget, ports: h.openPorts.map((p) => `${p.port}/${p.service}`),
      modbus: h.modbus?.readOk ? `read OK${h.modbus.deviceId ? ` · ${h.modbus.deviceId}` : ""}` : h.modbus?.reachable ? "reachable, read refused" : null,
      mqttAnonymous: h.mqtt.some((m) => m.anonymousAccepted),
    })),
    errors: o.errors.slice(0, 10),
  };
}

/** Called when an agent uploads its observations: grade, sign and store, or mark the job failed. */
export async function completeJob(jobId: string, agentUser: { id: string; role: string; name: string }, raw: unknown) {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job || job.userId !== agentUser.id) throw new Error("Job not found");
  if (job.status !== "RUNNING" && job.status !== "QUEUED") throw new Error(`Job is already ${job.status.toLowerCase()}`);
  const o = ObservationsSchema.parse(raw) as SiteObservations;
  const inputs = job.inputs as unknown as SiteInputs;
  const evaluation = job.productType === "ev_charger" ? evaluateCharger(o, inputs) : evaluateBess(o, inputs);
  await prisma.job.update({ where: { id: job.id }, data: { observations: o as unknown as object } });
  try {
    return await createSignedReport({
      user: agentUser, productType: job.productType as "ev_charger" | "bess_ems", assetId: job.assetId, siteName: job.siteName,
      category: "-", oem: inputs.oem, model: inputs.model, deviceName: inputs.assetSsid || null, tester: inputs.tester || agentUser.name,
      simulated: o.simulated, evaluation, telemetry: null, details: findings(o), disclosure: inputs.disclosure, jobId: job.id,
    });
  } catch (e) {
    const msg = e instanceof NoCreditsError ? e.message : "The report could not be issued.";
    await prisma.job.update({ where: { id: job.id }, data: { status: "FAILED", error: msg, finishedAt: new Date() } });
    throw e;
  }
}
