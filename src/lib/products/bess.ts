// BESS / EMS site under 50 MW, tested on site by the Zipsure field agent.
// Sites of 50 MW and above fall under the CEA Cyber Security in Power Sector Regulations, 2026 (from 1 April 2027);
// this checklist is a field screening, not that audit.
import { gradeFor, verdictOf, type TestDef } from "../bms/suite.ts";
import type { Evaluation, TestResult } from "../bms/types.ts";
import {
  CLEARTEXT_ADMIN, OT_PROTOCOLS, REMOTE_ACCESS, disclosureCheck, fmtHosts, modbusRead, mqttCheck, servicesCheck,
  tlsCheck, webAdminCheck, wifiCheck, type SiteInputs, type SiteObservations,
} from "./site.ts";

export const BESS_TESTS: TestDef[] = [
  { id: 1, group: "Access", title: "Wireless entry points on site", description: "Open or weakly secured Wi-Fi at the site, including the EMS's own hotspot." },
  { id: 2, group: "Command", title: "Control protocols exposed", description: "Modbus TCP, DNP3, IEC 104, IEC 61850 MMS, BACnet or OPC UA visible from the agent's network.", safetyCritical: true },
  { id: 3, group: "Command", title: "Modbus read without authentication", description: "Can the agent read registers on the PCS, BMS or EMS? Read-only probe.", safetyCritical: true },
  { id: 4, group: "Access", title: "MQTT broker", description: "Brokers that accept anonymous clients or run without TLS." },
  { id: 5, group: "Access", title: "Cleartext admin services", description: "Telnet, FTP or rlogin open on site equipment." },
  { id: 6, group: "Command", title: "Web HMI and EMS pages", description: "Pages that open without a login, or send it over plain HTTP.", safetyCritical: true },
  { id: 7, group: "Access", title: "Remote access exposed", description: "SSH, RDP, VNC, TeamViewer, AnyDesk, TR-069 or UPnP reachable on site." },
  { id: 8, group: "Integrity", title: "TLS on site services", description: "Old TLS versions, expired or self-signed certificates." },
  { id: 9, group: "Conditions", title: "Default configuration and disclosure", description: "Tested as delivered; manufacturer disclosure recorded." },
];
const SAFETY = BESS_TESTS.filter((t) => t.safetyCritical).map((t) => t.id);

export function evaluateBess(o: SiteObservations, inputs: SiteInputs): Evaluation {
  // Every host in scope counts: a BESS site is the asset.
  const hosts = o.hosts;
  const r: TestResult[] = [];
  r.push(wifiCheck(1, o, inputs.assetSsid, inputs.assetBleName));

  const ot = hosts.flatMap((h) => h.openPorts.filter((p) => OT_PROTOCOLS[p.port]).map((p) => `${OT_PROTOCOLS[p.port]} on ${h.ip}`));
  if (!ot.length) r.push({ id: 2, outcome: "pass", note: "No control protocols visible from the agent's network." });
  else if (inputs.testerNetwork === "ot") r.push({ id: 2, outcome: "warn", note: `Agent was on the control network, as expected; found ${fmtHosts(ot)}. Confirm this network is isolated from IT and guest Wi-Fi.` });
  else r.push({ id: 2, outcome: "fail", note: `Control protocols visible from the IT or guest network: ${fmtHosts(ot)}. They should be on a separate, firewalled network.` });

  r.push(modbusRead(3, hosts));
  r.push(mqttCheck(4, hosts));
  r.push(servicesCheck(5, hosts, CLEARTEXT_ADMIN, "fail", "Cleartext admin services"));
  r.push(webAdminCheck(6, hosts, "Web HMI"));
  r.push(servicesCheck(7, hosts, REMOTE_ACCESS, "warn", "Remote access services"));
  r.push(tlsCheck(8, hosts));
  r.push(disclosureCheck(9, inputs));

  if (!hosts.some((h) => h.openPorts.length)) {
    for (const x of r) if ([2, 3, 4, 5, 6, 7, 8].includes(x.id)) { x.outcome = "na"; x.note = "No devices answered in the scan scope. Check the agent's network and the scope."; }
  }
  const grade = gradeFor(r, SAFETY);
  return { results: r, grade, verdict: verdictOf(grade), uniformity: { score: null, spreadMv: null, label: null, outliers: [] } };
}
