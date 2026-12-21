import "server-only";
import { z } from "zod";
import { prisma } from "../db";
import { evaluate } from "../bms/suite";
import { BPAN_RE, newReportId, normaliseBpan } from "../ids";
import { assemble, encodePayload, sha256, toHex, type ProductCode } from "./bin";
import { chargeDecision } from "../plans";
import { profileComplete } from "../profile";
import type { Evaluation, Telemetry } from "../bms/types";
import { keyId, signBytes } from "./sign";
import type { SessionUser } from "../auth";

const num = z.number().finite();
const text = (max: number) => z.string().trim().max(max).default("");

export const IssueSchema = z.object({
  bpan: z.string().transform(normaliseBpan),
  category: z.enum(["L", "M", "N", "S"]),
  oem: text(80),
  bmsModel: text(80),
  tester: text(80),
  authorised: z.literal(true, { errorMap: () => ({ message: "Testing needs the owner's or manufacturer's authorization" }) }),
  observations: z.object({
    deviceName: text(64),
    simulated: z.boolean(),
    simulatorProfile: z.string().max(32).optional(),
    services: z.array(z.string().max(64)).max(64),
    connectedWithoutPairing: z.boolean(),
    dataReadWithoutAuth: z.boolean(),
    dataChannelError: z.string().max(200).optional(),
    configModeAccepted: z.boolean().nullable(),
    mosCommandAccepted: z.boolean().nullable(),
    mosSkippedReason: z.string().max(200).optional(),
    dfuServiceExposed: z.boolean(),
    defaultConfig: z.boolean(),
    disclosure: z.object({ chipset: text(120), profiles: text(120), services: text(400), pairingMethod: text(120), commands: text(2000) }),
    telemetry: z.object({
      packVoltage: num.min(0).max(1500),
      current: num.min(-2000).max(2000),
      soc: num.min(0).max(100).nullable(),
      cycles: z.number().int().min(0).max(65535),
      nominalAh: num.optional(),
      remainingAh: num.optional(),
      manufactureDate: z.string().max(10).optional(),
      protectionBits: z.number().int().min(0).max(65535),
      fetState: z.number().int().nullable(),
      cells: z.array(num.min(0).max(5)).max(255),
      temps: z.array(num.min(-60).max(200)).max(32),
      hardware: z.string().max(64).optional(),
    }).nullable(),
  }),
}).superRefine((x, ctx) => {
  // Traction packs need their BPAN. Stationary packs (home storage, inverter-UPS) may use the pack serial instead.
  if (x.category !== "S" && !BPAN_RE.test(x.bpan)) ctx.addIssue({ code: "custom", path: ["bpan"], message: "BPAN must be 21 letters or digits" });
  if (x.category === "S" && !BPAN_RE.test(x.bpan) && !/^[A-Z0-9._/]{4,32}$/.test(x.bpan)) ctx.addIssue({ code: "custom", path: ["bpan"], message: "Enter the BPAN or the pack serial (4–32 letters or digits)" });
});
export type IssueInput = z.input<typeof IssueSchema>;

export class NoCreditsError extends Error {}

export interface SignedReportInput {
  user: { id: string; role: string; name: string; accountType: string };
  productType: ProductCode;
  assetId: string;
  bpan?: string | null;
  category: "L" | "M" | "N" | "S" | "-";
  siteName?: string | null;
  oem: string;
  model: string;
  deviceName?: string | null;
  tester: string;
  simulated: boolean;
  evaluation: Evaluation;
  telemetry: Telemetry | null;
  details?: object | null; // what is stored for display: telemetry for packs, a findings summary for sites
  disclosure: object | null;
  jobId?: string;
}

/** Signs a ZSR v3 report, charges a credit for live tests, and stores it, all in one transaction. */
export async function createSignedReport(a: SignedReportInput) {
  const ev = a.evaluation;
  const t = a.telemetry;
  const id = newReportId();
  const kid = keyId();
  const issuedAt = Date.now();

  const payload = encodePayload({
    id, productType: a.productType, assetId: a.assetId, bpan: a.bpan ?? "", category: a.category,
    verdict: ev.verdict, grade: ev.grade, issuedAt,
    packVoltage: t?.packVoltage ?? 0, current: t?.current ?? 0, soc: t?.soc ?? null, cycles: t?.cycles ?? 0,
    cells: t?.cells ?? [], temps: t?.temps ?? [],
    tests: ev.results.map((r) => ({ id: r.id, outcome: r.outcome })),
    uniformity: ev.uniformity.score, simulated: a.simulated,
    oem: a.oem, bmsModel: a.model, tester: a.tester || a.user.name, keyId: kid,
  });
  const hash = await sha256(payload);
  const signed = new Uint8Array(payload.length + 32);
  signed.set(payload);
  signed.set(hash, payload.length);
  const signature = signBytes(signed);
  const bin = assemble(payload, hash, signature);
  return prisma.$transaction(async (tx) => {
    const me = await tx.user.findUniqueOrThrow({ where: { id: a.user.id }, select: { credits: true, phone: true, evBrand: true, evModel: true, onboardedAt: true } });
    const freeUsed = await tx.report.count({ where: { tier: "free", simulated: false, OR: [{ userId: a.user.id }, ...(me.phone ? [{ trialPhone: me.phone }] : [])] } });
    const d = chargeDecision({ role: a.user.role, productType: a.productType, simulated: a.simulated, freeUsed, credits: me.credits, profileComplete: profileComplete(me) });
    if ("error" in d) throw new NoCreditsError(d.error);
    if (d.charge) {
      const res = await tx.user.updateMany({ where: { id: a.user.id, credits: { gte: 1 } }, data: { credits: { decrement: 1 } } });
      if (res.count !== 1) throw new NoCreditsError("No live-test credits left.");
      await tx.creditEntry.create({ data: { userId: a.user.id, delta: -1, reason: "TEST", ref: id } });
    }
    const report = await tx.report.create({
      data: {
        id, tier: d.tier, trialPhone: d.tier === "free" ? me.phone : null, productType: a.productType, assetId: a.assetId, bpan: a.bpan ?? null, siteName: a.siteName ?? null,
        category: a.category, oem: a.oem || null, bmsModel: a.model || null, deviceName: a.deviceName || null,
        tester: a.tester || a.user.name, verdict: ev.verdict, grade: ev.grade, simulated: a.simulated,
        uniformity: ev.uniformity.score, spreadMv: ev.uniformity.spreadMv,
        telemetry: (a.details ?? t ?? undefined) as object | undefined, tests: ev.results as unknown as object,
        disclosure: a.disclosure ?? undefined,
        bin: Buffer.from(bin), sha256: toHex(hash), signature: toHex(signature), keyId: kid,
        userId: a.user.id, createdAt: new Date(issuedAt),
      },
    });
    if (a.jobId) await tx.job.update({ where: { id: a.jobId }, data: { reportId: report.id, status: "DONE", finishedAt: new Date() } });
    return report;
  });
}

/** Battery BMS tests, sent from the browser. */
export async function issueReport(user: SessionUser, raw: unknown) {
  const input = IssueSchema.parse(raw);
  const obs = input.observations;
  const t = obs.telemetry;
  return createSignedReport({
    user, productType: "bms", assetId: input.bpan, bpan: BPAN_RE.test(input.bpan) ? input.bpan : null, category: input.category,
    oem: input.oem, model: input.bmsModel || t?.hardware || "", deviceName: obs.deviceName, tester: input.tester || user.name,
    simulated: obs.simulated, evaluation: evaluate(obs), telemetry: t, disclosure: obs.disclosure,
  });
}
