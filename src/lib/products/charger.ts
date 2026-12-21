// EV charger, tested on site by the Zipsure field agent (plus the OCPP link details from the CMS).
import { gradeFor, verdictOf, type TestDef } from "../bms/suite.ts";
import type { Evaluation, TestResult } from "../bms/types.ts";
import {
  CLEARTEXT_ADMIN, REMOTE_ACCESS, disclosureCheck, fmtHosts, modbusRead, mqttCheck, portsOf, servicesCheck,
  targetsOf, tlsCheck, webAdminCheck, wifiCheck, type SiteInputs, type SiteObservations,
} from "./site.ts";

export const CHARGER_TESTS: TestDef[] = [
  { id: 1, group: "Access", title: "Commissioning hotspot and Bluetooth", description: "Does the charger's own Wi-Fi hotspot or BLE commissioning link use weak or no security?" },
  { id: 2, group: "Access", title: "Cleartext admin services", description: "Telnet, FTP or rlogin open on the charger." },
  { id: 3, group: "Command", title: "Local web admin", description: "Does the charger's web page open without a login, or send it over plain HTTP?", safetyCritical: true },
  { id: 4, group: "Access", title: "Remote management exposed", description: "SSH, TR-069, VNC, RDP, UPnP or remote-desktop tools reachable on site." },
  { id: 5, group: "Command", title: "Modbus TCP (load management)", description: "Can the agent read Modbus registers with no authentication? Read-only probe.", safetyCritical: true },
  { id: 6, group: "Access", title: "MQTT broker", description: "Does a broker on the charger accept anonymous clients, or run without TLS?" },
  { id: 7, group: "Integrity", title: "TLS on local services", description: "Old TLS versions, expired or self-signed certificates." },
  { id: 8, group: "Command", title: "OCPP link to the CMS", description: "Security profile and transport of the charger's backend link, as shown in the CMS.", safetyCritical: true },
  { id: 9, group: "Access", title: "Attack surface", description: "How many TCP services the charger exposes on the site network." },
  { id: 10, group: "Conditions", title: "Default configuration and disclosure", description: "Tested as delivered; manufacturer disclosure recorded." },
  { id: 11, group: "Command", title: "Remote commands from the CMS", description: "Reset, unlock, configuration and firmware commands need an authorized, logged operator in the CMS.", safetyCritical: true },
  { id: 12, group: "Integrity", title: "Signed firmware updates via OCPP", description: "The CMS pushes firmware as signed updates the charger verifies before installing." },
];
const SAFETY = CHARGER_TESTS.filter((t) => t.safetyCritical).map((t) => t.id);

export function evaluateCharger(o: SiteObservations, inputs: SiteInputs): Evaluation {
  const t = targetsOf(o);
  const r: TestResult[] = [];
  const unreachable = t.length === 0 || t.every((h) => h.openPorts.length === 0);

  r.push(wifiCheck(1, o, inputs.assetSsid, inputs.assetBleName));
  r.push(servicesCheck(2, t, CLEARTEXT_ADMIN, "fail", "Cleartext admin services"));
  r.push(webAdminCheck(3, t, "Charger web admin"));
  r.push(servicesCheck(4, t, REMOTE_ACCESS, "warn", "Remote management services"));
  r.push(modbusRead(5, t));
  r.push(mqttCheck(6, t));
  r.push(tlsCheck(7, t));

  const oc = inputs.ocpp;
  if (!oc || (oc.transport === "unknown" && oc.securityProfile === null)) r.push({ id: 8, outcome: "na", note: "OCPP link details not entered from the CMS." });
  else if (oc.transport === "ws" || oc.securityProfile === 0 || oc.securityProfile === 1)
    r.push({ id: 8, outcome: "fail", note: `OCPP runs ${oc.transport === "ws" ? "over unencrypted ws://" : `on security profile ${oc.securityProfile}`}: anyone on the path can read or inject charger commands.` });
  else if (oc.securityProfile === 2) r.push({ id: 8, outcome: "pass", note: "OCPP over TLS with password authentication (security profile 2). Profile 3 adds client certificates." });
  else if (oc.securityProfile === 3) r.push({ id: 8, outcome: "pass", note: "OCPP over TLS with client certificates (security profile 3)." });
  else r.push({ id: 8, outcome: "warn", note: "OCPP over wss://, but the security profile is unknown." });

  const ports = t.flatMap(portsOf);
  if (unreachable) r.push({ id: 9, outcome: "na", note: "The charger was not reachable from the agent: check its IP and that the agent is on the same network." });
  else r.push({ id: 9, outcome: ports.length > 3 ? "warn" : "pass", note: `${ports.length} open TCP port(s): ${fmtHosts(ports.map(String))}.` });

  r.push(disclosureCheck(10, inputs));

  const rc = oc?.remoteCommandAuth ?? "unknown", fw = oc?.signedFirmware ?? "unknown";
  r.push(rc === "yes" ? { id: 11, outcome: "pass", note: "Remote commands need an authorized operator and are logged in the CMS." }
    : rc === "no" ? { id: 11, outcome: "fail", note: "Any CMS user can reset, unlock or reconfigure the charger remotely." }
    : { id: 11, outcome: "warn", note: "Authorization of remote commands in the CMS was not checked." });
  r.push(fw === "yes" ? { id: 12, outcome: "pass", note: "Firmware is pushed as signed updates (SignedUpdateFirmware)." }
    : fw === "no" ? { id: 12, outcome: "fail", note: "Firmware updates are not signed: a tampered image would install." }
    : { id: 12, outcome: "warn", note: "Firmware update signing was not checked in the CMS." });

  if (unreachable) for (const x of r) if ([2, 3, 4, 5, 6, 7].includes(x.id)) { x.outcome = "na"; x.note = "Charger not reachable from the agent."; }
  const grade = gradeFor(r, SAFETY);
  return { results: r, grade, verdict: verdictOf(grade), uniformity: { score: null, spreadMv: null, label: null, outliers: [] } };
}
