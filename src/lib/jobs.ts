import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "./db";
import { evaluateCharger } from "./products/charger";
import { evaluateBess } from "./products/bess";
import { evaluateVehicle, type VehicleInputs, type VehicleObservations } from "./products/vehicle";
import { evaluateIot, IOT_CATEGORIES, type IotInputs } from "./products/iot";
import { evaluatePlant, type PlantInputs, type PlantObservations } from "./products/plant";
import { scopeError, isPrivateIpv4 } from "./products/scope";
import type { SiteInputs, SiteObservations } from "./products/site";
import { createSignedReport, NoCreditsError } from "./report/issue";

const text = (max: number) => z.string().trim().max(max).default("");

const yn = z.enum(["yes", "no", "unknown"]);

export const SiteJobSchema = z.object({
  productType: z.enum(["ev_charger", "bess_ems", "iot_device"]),
  agentId: z.string().min(1, "Choose an agent"),
  assetId: z.string().trim().min(3, "Enter the asset's serial number or ID").max(64),
  siteName: z.string().trim().min(2, "Enter the site name").max(120),
  // Connected devices may have no local network at all (cellular-only): then the agent scans the air only.
  scope: z.string().trim().max(600).superRefine((s, ctx) => { if (!s) return; const e = scopeError(s); if (e) ctx.addIssue({ code: "custom", message: e }); }),
  targets: z.string().trim().max(600).default("").superRefine((s, ctx) => {
    for (const ip of s.split(",").map((x) => x.trim()).filter(Boolean)) if (!isPrivateIpv4(ip)) ctx.addIssue({ code: "custom", message: `Target "${ip}" must be a private IPv4 address.` });
  }),
  oem: text(80), model: text(80), tester: text(80),
  assetSsid: text(64), assetBleName: text(64),
  defaultConfig: z.boolean(),
  authorised: z.literal(true, { error: "Testing needs the site owner's written authorization" }),
  disclosure: z.object({ chipset: text(120), profiles: text(120), services: text(400), pairingMethod: text(120), commands: text(2000) }),
  ocpp: z.object({ transport: z.enum(["wss", "ws", "unknown"]), securityProfile: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).nullable(),
    remoteCommandAuth: yn.default("unknown"), signedFirmware: yn.default("unknown") }).optional(),
  testerNetwork: z.enum(["ot", "it_or_guest"]).optional(),
  deviceCategory: z.enum(Object.keys(IOT_CATEGORIES) as [keyof typeof IOT_CATEGORIES, ...(keyof typeof IOT_CATEGORIES)[]]).optional(),
  connectivity: z.object({ wifi: z.boolean(), lan: z.boolean(), ble: z.boolean(), cellular: z.boolean() }).optional(),
  evidence: z.object({
    uniquePassword: yn, cloudTls: yn, signedOta: yn, firmwareVersion: text(60), advisories: z.enum(["none", "found", "not_checked"]),
    vdpUrl: text(200), supportUntil: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Support end date as YYYY-MM-DD").default(""),
    readingsPlausible: z.enum(["yes", "no", "not_checked"]), perDeviceCert: yn, privateApn: yn, secureBoot: yn,
  }).optional(),
}).superRefine((j, ctx) => {
  if (!j.scope && j.productType !== "iot_device") ctx.addIssue({ code: "custom", path: ["scope"], message: "Enter the network range to scan" });
  if (j.productType === "iot_device" && (!j.deviceCategory || !j.connectivity || !j.evidence)) ctx.addIssue({ code: "custom", message: "Choose the device type and fill in the evidence" });
});

const ipList = z.string().trim().max(2000).prefault("").transform((s) => s.split(/[\s,]+/).filter(Boolean)).superRefine((xs, ctx) => {
  for (const ip of xs) if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) ctx.addIssue({ code: "custom", message: `"${ip}" is not an IPv4 address` });
});
export const PlantJobSchema = z.object({
  productType: z.literal("grid_plant"),
  agentId: z.string().min(1, "Choose an agent"),
  assetId: z.string().trim().min(3, "Enter the plant ID").max(64),
  siteName: z.string().trim().min(2, "Enter the plant name").max(120),
  oem: text(80), model: text(80), tester: text(80),
  plantType: z.enum(["bess", "solar", "hybrid", "substation"]),
  capacityMw: z.number().min(0).max(100000),
  authorisedMasters: ipList, knownAssets: ipList,
  source: z.enum(["live", "file"]),
  iface: z.string().trim().regex(/^[a-z0-9._-]{1,15}$/i, "Interface name like eth1").default("eth1"),
  seconds: z.number().int().min(30).max(3600),
  authorised: z.literal(true, { error: "Testing needs the plant owner's written authorization" }),
  governance: z.object({ ciso: yn, incidentReporting: yn, vendorEvidence: yn }),
});

const yesNo = z.enum(["yes", "no", "unknown"]);
export const VehicleJobSchema = z.object({
  productType: z.literal("vehicle_can"),
  agentId: z.string().min(1, "Choose an agent"),
  assetId: z.string().trim().toUpperCase().regex(/^[A-HJ-NPR-Z0-9]{17}$/, "Enter the 17-character VIN (no I, O or Q)"),
  siteName: z.string().trim().min(2, "Enter the fleet, depot or workshop").max(120),
  oem: text(80), model: text(80), tester: text(80),
  vehicleType: z.enum(["car", "bus_truck"]),
  accessPoint: z.enum(["obd_port", "j1939_diag", "zeflash", "other"]),
  source: z.enum(["socketcan", "file"]),
  iface: z.string().trim().regex(/^[a-z0-9]{1,15}$/i, "Interface name like can0").default("can0"),
  bitrate: z.union([z.literal(125000), z.literal(250000), z.literal(500000), z.literal(1000000)]),
  seconds: z.number().int().min(10).max(1800),
  active: z.boolean(),
  captureListenOnly: z.boolean().default(false),
  defaultConfig: z.boolean(),
  authorised: z.literal(true, { error: "Testing needs the vehicle owner's or fleet operator's written authorization" }),
  disclosure: z.object({ secoc: yesNo, gateway: yesNo, diagWritesProtected: yesNo, telematicsAuth: yesNo, canDeviceListenOnlyHw: yesNo, notes: text(1000) }),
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
      loginForm: z.boolean(), basicAuth: z.boolean(), redirectsToHttps: z.boolean(), legacyTlsOnly: z.boolean().optional(), loginHint: z.boolean().optional(), error: s(200).optional() })).max(16),
    tls: z.array(z.object({ port, version: s(20).optional(), cipher: s(80).optional(), certExpired: z.boolean().optional(), selfSigned: z.boolean().optional(),
      legacyAccepted: z.boolean().optional(), modernRefused: z.boolean().optional(), handshakeRefused: z.boolean().optional(), error: s(200).optional() })).max(16),
    modbus: z.object({ port, reachable: z.boolean(), readOk: z.boolean(), deviceId: s(120).optional(), exceptionCode: z.number().int().optional() }).nullable(),
    mqtt: z.array(z.object({ port, tls: z.boolean(), anonymousAccepted: z.boolean(), returnCode: z.number().int().optional(), handshakeRefused: z.boolean().optional() })).max(4),
  })).max(256),
  errors: z.array(s(300)).max(50),
});

const VehicleObservationsSchema = z.object({
  agent: z.object({ version: s(32), platform: s(80) }),
  simulated: z.boolean(), startedAt: s(40), finishedAt: s(40),
  source: z.enum(["socketcan", "file"]), interface: s(32), bitrate: z.number().int().positive(), listenOnly: z.boolean().nullable(),
  durationS: z.number().nonnegative(), frames: z.number().int().nonnegative(), protocol: z.enum(["j1939", "iso11898-11bit", "mixed"]),
  idsStd: z.number().int(), idsExt: z.number().int(), ecuCount: z.number().int(), nonDiagIds: z.number().int(), busLoadPct: z.number(),
  powertrainVisible: z.array(s(80)).max(20),
  topIds: z.array(z.object({ id: s(12), ext: z.boolean(), count: z.number().int(), dlc: z.number().int(), periodMs: z.number().nullable(),
    pgn: z.number().int().optional(), pgnName: s(80).optional(), sa: z.number().int().optional() })).max(60),
  j1939: z.object({ addressClaims: z.array(z.object({ sa: z.number().int(), name: s(16) })).max(60), conflicts: z.array(z.number().int()).max(60),
    dm13Seen: z.boolean(), dm1ActiveDtcs: z.number().int(), vin: s(40), componentId: s(120), requestsFrom: z.array(z.number().int()).max(60) }),
  diag: z.object({ obdRequests: z.number().int(), udsRequests: z.number().int(), udsWriteServices: z.array(s(40)).max(10), sources: z.array(s(40)).max(40) }),
  timingAnomalies: z.array(z.object({ id: s(12), note: s(200) })).max(20),
  active: z.object({ performed: z.boolean(), obdResponders: z.array(s(12)).max(16), obdPidsSupported: z.record(z.string(), s(16)), obdVin: s(40),
    udsVin: z.record(z.string(), s(40)), j1939Vin: s(40), j1939ComponentId: s(120), framesSent: z.array(s(40)).max(40), notes: z.array(s(200)).max(20) }).nullable(),
  errors: z.array(s(300)).max(50),
});

const PlantObservationsSchema = z.object({
  agent: z.object({ version: s(32), platform: s(80) }),
  simulated: z.boolean(), startedAt: s(40), finishedAt: s(40),
  source: z.enum(["live", "file"]), interface: s(32), durationS: z.number().nonnegative(),
  packets: z.number().int().nonnegative(), sentPackets: z.number().int().nonnegative(), listenOnly: z.boolean(),
  hosts: z.array(z.object({ ip: s(40), public: z.boolean(), roles: z.array(s(40)).max(10) })).max(500),
  flows: z.array(z.object({ src: s(40), dst: s(40), proto: s(40), dport: z.number().int().min(0).max(65535), packets: z.number().int(), bytes: z.number().int() })).max(500),
  commands: z.array(z.object({ proto: s(40), src: s(40), dst: s(40), kind: z.enum(["write", "operate", "restart", "file"]), code: s(40), count: z.number().int() })).max(300),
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
  const agent = await prisma.agent.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: { select: { id: true, role: true, name: true, credits: true, accountType: true } } } });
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

/** Vehicle findings kept on the report: the bus summary, not the raw frames. */
function vehicleFindings(o: VehicleObservations) {
  return {
    kind: "vehicle", agent: o.agent, source: o.source, interface: o.interface, bitrate: o.bitrate, listenOnly: o.listenOnly,
    startedAt: o.startedAt, durationS: o.durationS, frames: o.frames, protocol: o.protocol, ecuCount: o.ecuCount,
    nonDiagIds: o.nonDiagIds, busLoadPct: o.busLoadPct, powertrainVisible: o.powertrainVisible, topIds: o.topIds.slice(0, 15),
    j1939: { vin: o.j1939.vin, componentId: o.j1939.componentId, conflicts: o.j1939.conflicts, dm13Seen: o.j1939.dm13Seen, dm1ActiveDtcs: o.j1939.dm1ActiveDtcs, claims: o.j1939.addressClaims.length },
    diag: o.diag, timingAnomalies: o.timingAnomalies.slice(0, 5),
    active: o.active && { obdResponders: o.active.obdResponders, obdVin: o.active.obdVin, udsVin: o.active.udsVin, j1939Vin: o.active.j1939Vin, framesSent: o.active.framesSent },
    errors: o.errors.slice(0, 10),
  };
}

/** Called when an agent uploads its observations: grade, sign and store, or mark the job failed. */
export async function completeJob(jobId: string, agentUser: { id: string; role: string; name: string; accountType: string }, raw: unknown) {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job || job.userId !== agentUser.id) throw new Error("Job not found");
  if (job.status !== "RUNNING" && job.status !== "QUEUED") throw new Error(`Job is already ${job.status.toLowerCase()}`);
  let args;
  if (job.productType === "grid_plant") {
    const p = PlantObservationsSchema.parse(raw) as PlantObservations;
    const pi = job.inputs as unknown as PlantInputs;
    await prisma.job.update({ where: { id: job.id }, data: { observations: p as unknown as object } });
    args = { productType: "grid_plant" as const, evaluation: evaluatePlant(p, pi), simulated: p.simulated, oem: pi.oem, model: pi.model, deviceName: null, tester: pi.tester,
      disclosure: { plantType: pi.plantType, capacityMw: pi.capacityMw, governance: pi.governance },
      details: { kind: "plant", agent: p.agent, source: p.source, interface: p.interface, startedAt: p.startedAt, durationS: p.durationS, packets: p.packets, sentPackets: p.sentPackets,
        capacityMw: pi.capacityMw, plantType: pi.plantType, hosts: p.hosts.slice(0, 60), flows: [...p.flows].sort((a, b) => b.packets - a.packets).slice(0, 25),
        commands: p.commands.slice(0, 25), errors: p.errors.slice(0, 10) } };
  } else if (job.productType === "vehicle_can") {
    const v = VehicleObservationsSchema.parse(raw) as VehicleObservations;
    const vi = job.inputs as unknown as VehicleInputs;
    await prisma.job.update({ where: { id: job.id }, data: { observations: v as unknown as object } });
    args = { productType: "vehicle_can" as const, evaluation: evaluateVehicle(v, vi), details: vehicleFindings(v), simulated: v.simulated,
      oem: vi.oem, model: vi.model, deviceName: vi.accessPoint, tester: vi.tester, disclosure: vi.disclosure };
  } else {
    const o = ObservationsSchema.parse(raw) as SiteObservations;
    const inputs = job.inputs as unknown as SiteInputs;
    await prisma.job.update({ where: { id: job.id }, data: { observations: o as unknown as object } });
    args = { productType: job.productType as "ev_charger" | "bess_ems" | "iot_device",
      evaluation: job.productType === "ev_charger" ? evaluateCharger(o, inputs) : job.productType === "iot_device" ? evaluateIot(o, inputs as IotInputs) : evaluateBess(o, inputs),
      details: findings(o), simulated: o.simulated, oem: inputs.oem, model: inputs.model, deviceName: inputs.assetSsid || null, tester: inputs.tester,
      disclosure: inputs.disclosure };
  }
  try {
    return await createSignedReport({
      user: agentUser, productType: args.productType, assetId: job.assetId, siteName: job.siteName, category: "-",
      oem: args.oem, model: args.model, deviceName: args.deviceName, tester: args.tester || agentUser.name,
      simulated: args.simulated, evaluation: args.evaluation, telemetry: null, details: args.details, disclosure: args.disclosure, jobId: job.id,
    });
  } catch (e) {
    const msg = e instanceof NoCreditsError ? e.message : "The report could not be issued.";
    await prisma.job.update({ where: { id: job.id }, data: { status: "FAILED", error: msg, finishedAt: new Date() } });
    throw e;
  }
}
