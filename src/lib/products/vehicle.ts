// EV car or e-bus/truck, assessed from its CAN bus by the Zipsure field agent or a Zeflash listen-only capture.
// Based on international standards: ISO 11898 (CAN), SAE J1939 (buses/trucks), ISO 15765-4 and SAE J1979 (OBD-II),
// ISO 14229 (UDS), with ISO/SAE 21434 terms. A field assessment, not a type approval.
import { gradeFor, verdictOf, type TestDef } from "../bms/suite.ts";
import type { Evaluation, TestResult } from "../bms/types.ts";
import { fmtHosts } from "./site.ts";

type YesNo = "yes" | "no" | "unknown";

export interface VehicleObservations {
  agent: { version: string; platform: string };
  simulated: boolean;
  startedAt: string;
  finishedAt: string;
  source: "socketcan" | "file";
  interface: string;
  bitrate: number;
  listenOnly: boolean | null;
  durationS: number;
  frames: number;
  protocol: "j1939" | "iso11898-11bit" | "mixed";
  idsStd: number;
  idsExt: number;
  ecuCount: number;
  nonDiagIds: number;
  busLoadPct: number;
  powertrainVisible: string[];
  topIds: { id: string; ext: boolean; count: number; dlc: number; periodMs: number | null; pgn?: number; pgnName?: string; sa?: number }[];
  j1939: { addressClaims: { sa: number; name: string }[]; conflicts: number[]; dm13Seen: boolean; dm1ActiveDtcs: number; vin: string; componentId: string; requestsFrom: number[] };
  diag: { obdRequests: number; udsRequests: number; udsWriteServices: string[]; sources: string[] };
  timingAnomalies: { id: string; note: string }[];
  active: null | {
    performed: boolean; obdResponders: string[]; obdPidsSupported: Record<string, string>; obdVin: string;
    udsVin: Record<string, string>; j1939Vin: string; j1939ComponentId: string; framesSent: string[]; notes: string[];
  };
  errors: string[];
}

export interface VehicleInputs {
  assetId: string; // VIN
  siteName: string; // fleet, depot or workshop
  oem: string;
  model: string;
  tester: string;
  vehicleType: "car" | "bus_truck";
  accessPoint: "obd_port" | "j1939_diag" | "zeflash" | "other";
  defaultConfig: boolean;
  disclosure: { secoc: YesNo; gateway: YesNo; diagWritesProtected: YesNo; telematicsAuth: YesNo; canDeviceListenOnlyHw: YesNo; notes: string };
}

export const VEHICLE_TESTS: TestDef[] = [
  { id: 1, group: "Conditions", title: "Listen-only capture", description: "The capture was taken with the CAN controller in listen-only mode, so the test could not disturb the vehicle." },
  { id: 2, group: "Access", title: "Gateway isolation at the access point", description: "Does the diagnostic port expose drivetrain and battery traffic, or only diagnostics?", safetyCritical: true },
  { id: 3, group: "Integrity", title: "Message authentication (SecOC)", description: "Are safety-relevant CAN messages authenticated, so a plugged-in device can't spoof them?", safetyCritical: true },
  { id: 4, group: "Integrity", title: "Conflicting or duplicate senders", description: "J1939 address-claim conflicts: two nodes using one source address.", safetyCritical: true },
  { id: 5, group: "Integrity", title: "Timing anomalies", description: "Periodic messages arriving with extra frames between cycles, a sign of injection." },
  { id: 6, group: "Command", title: "Bus-silencing commands", description: "J1939 DM13 stop-broadcast commands seen on the bus." },
  { id: 7, group: "Access", title: "Diagnostic traffic in normal operation", description: "Other diagnostic tools or dongles active on the bus, and any UDS write services seen." },
  { id: 8, group: "Integrity", title: "Bus load headroom", description: "How close the bus is to saturation, which sets how easily it can be flooded." },
  { id: 9, group: "Integrity", title: "Identity consistency", description: "VIN broadcast or read from the ECUs matches the vehicle under test." },
  { id: 10, group: "Command", title: "Diagnostic write protection", description: "UDS writes, resets, routines and reflashing need security access (ISO 14229).", safetyCritical: true },
  { id: 11, group: "Access", title: "Connected devices on the bus", description: "Telematics remote commands authenticated; fitted 4G CAN devices listen-only in hardware." },
  { id: 12, group: "Conditions", title: "Test conditions and disclosure", description: "As-delivered configuration; OEM or fleet disclosure recorded." },
];
const SAFETY = VEHICLE_TESTS.filter((t) => t.safetyCritical).map((t) => t.id);

const fromYesNo = (id: number, v: YesNo, yes: string, no: string, unknown: string): TestResult =>
  v === "yes" ? { id, outcome: "pass", note: yes } : v === "no" ? { id, outcome: "fail", note: no } : { id, outcome: "warn", note: unknown };

export function evaluateVehicle(o: VehicleObservations, inp: VehicleInputs): Evaluation {
  const r: TestResult[] = [];
  const d = inp.disclosure;
  const j = o.protocol !== "iso11898-11bit";

  r.push(o.listenOnly === true ? { id: 1, outcome: "pass", note: `${o.frames} frames over ${o.durationS} s at ${o.bitrate / 1000} kbit/s, controller in listen-only mode.` }
    : o.listenOnly === false ? { id: 1, outcome: "fail", note: "The capture was not taken in listen-only mode." }
    : { id: 1, outcome: "warn", note: "Listen-only mode could not be confirmed for this capture." });

  if (inp.accessPoint === "zeflash") {
    r.push({ id: 2, outcome: "na", note: "Captured by a fitted device, not at the diagnostic port. Repeat at the OBD / J1939 connector to judge isolation." });
  } else if (inp.vehicleType === "car") {
    r.push(o.nonDiagIds > 0
      ? { id: 2, outcome: "fail", note: `${o.nonDiagIds} non-diagnostic message IDs visible at the ${inp.accessPoint === "obd_port" ? "OBD port" : "access point"}: a device plugged in here sees, and could write to, the vehicle network.` }
      : { id: 2, outcome: "pass", note: "Only diagnostic IDs reach the port: a gateway is filtering." });
  } else {
    r.push(o.powertrainVisible.length
      ? { id: 2, outcome: "warn", note: `Drivetrain traffic (${o.powertrainVisible.join(", ")}) and ${o.ecuCount} ECUs visible at the diagnostic connector. Common on J1939 vehicles, but a gateway or separate diagnostic bus would limit what a plugged-in device can reach.` }
      : { id: 2, outcome: "pass", note: "No drivetrain traffic at the diagnostic connector." });
  }

  r.push(fromYesNo(3, d.secoc, "Disclosure: safety-relevant messages carry authentication (AUTOSAR SecOC or equivalent).",
    "Disclosure: messages are not authenticated. Any node on the bus can send frames the ECUs will trust.",
    "Message authentication not disclosed. It can't be confirmed from traffic alone; ask the OEM."));

  if (!j) r.push({ id: 4, outcome: "na", note: "Address claiming is a J1939 feature; not applicable to this 11-bit bus." });
  else if (o.j1939.conflicts.length) r.push({ id: 4, outcome: "fail", note: `Two different devices claimed source address ${o.j1939.conflicts.join(", ")}: an unknown or rogue node may be on the bus.` });
  else r.push({ id: 4, outcome: "pass", note: `${o.j1939.addressClaims.length} address claim(s), no conflicts.` });

  r.push(o.timingAnomalies.length
    ? { id: 5, outcome: "warn", note: `Irregular timing on ${fmtHosts(o.timingAnomalies.map((a) => a.id))}: ${o.timingAnomalies[0].note}. Check for a second sender.` }
    : { id: 5, outcome: "pass", note: "Periodic messages keep regular timing." });

  r.push(!j ? { id: 6, outcome: "na", note: "DM13 is a J1939 command; not applicable to this 11-bit bus." }
    : o.j1939.dm13Seen ? { id: 6, outcome: "warn", note: "A DM13 stop-broadcast command was seen: it can silence ECUs. Confirm which tool sent it." }
    : { id: 6, outcome: "pass", note: "No bus-silencing commands seen." });

  if (o.diag.udsWriteServices.length) r.push({ id: 7, outcome: "fail", note: `Diagnostic write services seen in normal operation: ${o.diag.udsWriteServices.join(", ")}. Something on the bus is changing ECUs.` });
  else if (o.diag.sources.length) r.push({ id: 7, outcome: "warn", note: `Diagnostic requests from ${fmtHosts(o.diag.sources)} during normal operation: a dongle or tool is connected.` });
  else r.push({ id: 7, outcome: "pass", note: "No diagnostic traffic from other tools during the capture." });

  r.push({ id: 8, outcome: o.busLoadPct > 85 ? "fail" : o.busLoadPct > 70 ? "warn" : "pass", note: `Estimated bus load ${o.busLoadPct}% at ${o.bitrate / 1000} kbit/s.` });

  const vins = [o.j1939.vin, o.active?.obdVin, o.active?.j1939Vin, ...Object.values(o.active?.udsVin ?? {})].filter((v): v is string => !!v);
  const want = inp.assetId.trim().toUpperCase();
  if (!vins.length) r.push({ id: 9, outcome: "na", note: "No VIN broadcast or read during the test." });
  else {
    const bad = [...new Set(vins.filter((v) => v.toUpperCase() !== want))];
    r.push(bad.length ? { id: 9, outcome: "fail", note: `ECU reports VIN ${bad.join(", ")}, not ${want}: a swapped or cloned ECU, or the wrong vehicle.` }
      : { id: 9, outcome: "pass", note: `VIN ${want} confirmed from ${vins.length} source(s).` });
  }

  const responders = o.active?.obdResponders.length ? ` On-site reads reached ${o.active.obdResponders.join(", ")}.` : "";
  r.push(fromYesNo(10, d.diagWritesProtected, `Disclosure: writes, resets and reflashing need UDS security access.${responders}`,
    `Disclosure: diagnostic writes work without security access.${responders}`, `Diagnostic write protection not disclosed.${responders} Not probed: Zipsure never sends write or security-access requests.`));

  const t = d.telematicsAuth, h = d.canDeviceListenOnlyHw;
  if (t === "no" || h === "no") r.push({ id: 11, outcome: "fail", note: [t === "no" && "telematics remote commands are not authenticated", h === "no" && "a fitted 4G CAN device can transmit"].filter(Boolean).join("; ") + "." });
  else if (t === "yes" && h === "yes") r.push({ id: 11, outcome: "pass", note: "Telematics commands authenticated; fitted 4G CAN devices are listen-only in hardware." });
  else r.push({ id: 11, outcome: "warn", note: "Telematics authentication or hardware listen-only on fitted CAN devices not confirmed." });

  r.push({ id: 12, outcome: inp.defaultConfig ? "pass" : "warn", note: inp.defaultConfig ? "Tested as delivered." : "As-delivered configuration not confirmed." });

  const grade = gradeFor(r, SAFETY);
  return { results: r, grade, verdict: verdictOf(grade), uniformity: { score: null, spreadMv: null, label: null, outliers: [] } };
}
