// Grid-scale BESS and solar plants (50 MW and above), assessed by a listen-only site agent on a mirror (SPAN) port
// or from a packet capture the plant's own team took. The agent never sends a packet onto the plant network.
// The CEA (Cyber Security in Power Sector) Regulations, 2026 apply to these sites from 1 April 2027; this checklist
// gives field evidence for that work, it is not the audit itself.
import { gradeFor, verdictOf, type TestDef } from "../bms/suite.ts";
import type { Evaluation, TestResult } from "../bms/types.ts";
import { fmtHosts } from "./site.ts";
import type { YesNo } from "./iot.ts";

export interface PlantFlow { src: string; dst: string; proto: string; dport: number; packets: number; bytes: number }
export interface PlantCommand { proto: string; src: string; dst: string; kind: "write" | "operate" | "restart" | "file"; code: string; count: number }

export interface PlantObservations {
  agent: { version: string; platform: string };
  simulated: boolean;
  startedAt: string;
  finishedAt: string;
  source: "live" | "file";
  interface: string;
  durationS: number;
  packets: number;
  /** Packets the agent itself transmitted: always 0 for a valid passive capture. */
  sentPackets: number;
  listenOnly: boolean;
  hosts: { ip: string; public: boolean; roles: string[] }[];
  flows: PlantFlow[];
  commands: PlantCommand[];
  errors: string[];
}

export interface PlantInputs {
  assetId: string;
  siteName: string;
  oem: string;
  model: string;
  tester: string;
  plantType: "bess" | "solar" | "hybrid" | "substation";
  capacityMw: number;
  /** SCADA / EMS / RTU masters allowed to send commands. */
  authorisedMasters: string[];
  /** Every device expected on the captured segment (blank = not given). */
  knownAssets: string[];
  governance: { ciso: YesNo; incidentReporting: YesNo; vendorEvidence: YesNo };
}

export const CONTROL_PROTOCOLS = ["Modbus TCP", "DNP3", "IEC 60870-5-104", "IEC 61850 MMS", "OPC UA", "BACnet"];
export const SECURE_CONTROL = ["Modbus TCP/TLS", "IEC 60870-5-104/TLS", "IEC 61850 MMS/TLS", "DNP3/TLS"];
export const CLEARTEXT = ["Telnet", "FTP", "HTTP", "SNMP"];
export const REMOTE = ["RDP", "VNC", "TeamViewer", "AnyDesk", "SSH"];

export const PLANT_TESTS: TestDef[] = [
  { id: 1, group: "Conditions", title: "Passive capture", description: "The agent only listened: mirror port or capture file, and zero packets sent." },
  { id: 2, group: "Command", title: "Commands from unauthorized sources", description: "Write, operate or setpoint commands sent by anything other than the listed SCADA / EMS masters.", safetyCritical: true },
  { id: 3, group: "Command", title: "Unauthenticated control commands", description: "Commands sent over protocols with no authentication (Modbus, DNP3 without Secure Authentication, IEC 104 without IEC 62351)." },
  { id: 4, group: "Integrity", title: "Control protocols without TLS", description: "Control traffic in cleartext instead of the IEC 62351 secured variants." },
  { id: 5, group: "Access", title: "Unknown devices on the control network", description: "Devices seen talking that are not on the plant's asset list." },
  { id: 6, group: "Access", title: "Internet traffic from the control network", description: "Any traffic between the control segment and public internet addresses.", safetyCritical: true },
  { id: 7, group: "Access", title: "Cleartext admin protocols", description: "Telnet, FTP, plain HTTP or SNMP in use on the control segment." },
  { id: 8, group: "Access", title: "Remote access in use", description: "RDP, VNC, TeamViewer, AnyDesk or SSH sessions on the control segment." },
  { id: 9, group: "Command", title: "Restarts and file transfers", description: "Device restarts, firmware or file transfers seen during the capture." },
  { id: 10, group: "Conditions", title: "Governance and regulatory applicability", description: "CISO named, incident reporting to CERT-In / CSIRT-Power in place, vendor security evidence on file." },
];
const SAFETY = PLANT_TESTS.filter((t) => t.safetyCritical).map((t) => t.id);

export function evaluatePlant(o: PlantObservations, i: PlantInputs): Evaluation {
  const r: TestResult[] = [];
  const empty = o.packets === 0;

  // 1. Passive.
  if (o.sentPackets > 0) r.push({ id: 1, outcome: "fail", note: `The agent sent ${o.sentPackets} packet(s). Repeat with a mirror port or a capture file.` });
  else if (empty) r.push({ id: 1, outcome: "fail", note: "The capture is empty: check the mirror port and the interface." });
  else r.push({ id: 1, outcome: "pass", note: `${o.packets.toLocaleString("en-IN")} packets over ${Math.round(o.durationS)} s, ${o.source === "file" ? "from a capture file" : `listening on ${o.interface}`}; nothing sent.` });

  // 2. Commands from unauthorized sources.
  const cmds = o.commands.filter((c) => c.kind === "write" || c.kind === "operate");
  const srcs = [...new Set(cmds.map((c) => c.src))];
  if (!cmds.length) r.push({ id: 2, outcome: "pass", note: "No write or operate commands during the capture." });
  else if (!i.authorisedMasters.length) r.push({ id: 2, outcome: "warn", note: `Commands sent by ${fmtHosts(srcs)}; the list of authorized masters was not given.` });
  else {
    const rogue = cmds.filter((c) => !i.authorisedMasters.includes(c.src));
    r.push(rogue.length
      ? { id: 2, outcome: "fail", note: `Commands from unauthorized sources: ${fmtHosts(rogue.map((c) => `${c.src} → ${c.dst} ${c.proto} ${c.code} ×${c.count}`))}.` }
      : { id: 2, outcome: "pass", note: `All ${cmds.reduce((a, c) => a + c.count, 0)} commands came from the authorized masters.` });
  }

  // 3. Unauthenticated commands.
  const plainCmds = cmds.filter((c) => CONTROL_PROTOCOLS.includes(c.proto));
  r.push(plainCmds.length
    ? { id: 3, outcome: "warn", note: `Commands over unauthenticated protocols: ${fmtHosts([...new Set(plainCmds.map((c) => c.proto))])}. Anyone on this segment could send the same.` }
    : { id: 3, outcome: "pass", note: cmds.length ? "Commands seen only over secured protocols." : "No commands seen." });

  // 4. Control protocols without TLS.
  const ctl = o.flows.filter((f) => CONTROL_PROTOCOLS.includes(f.proto));
  const sec = o.flows.filter((f) => SECURE_CONTROL.includes(f.proto));
  if (!ctl.length && !sec.length) r.push({ id: 4, outcome: empty ? "na" : "warn", note: "No control protocol traffic seen: check the mirror port covers the control network." });
  else if (ctl.length) r.push({ id: 4, outcome: "warn", note: `Cleartext control traffic: ${fmtHosts([...new Set(ctl.map((f) => f.proto))])} between ${new Set(ctl.flatMap((f) => [f.src, f.dst])).size} devices.` });
  else r.push({ id: 4, outcome: "pass", note: `Control traffic secured: ${fmtHosts([...new Set(sec.map((f) => f.proto))])}.` });

  // 5. Unknown devices.
  const local = o.hosts.filter((h) => !h.public).map((h) => h.ip);
  if (!i.knownAssets.length) r.push({ id: 5, outcome: "na", note: `Asset list not given; ${local.length} devices seen.` });
  else {
    const unknown = local.filter((ip) => !i.knownAssets.includes(ip));
    r.push(unknown.length ? { id: 5, outcome: "warn", note: `Not on the asset list: ${fmtHosts(unknown)}.` } : { id: 5, outcome: "pass", note: `All ${local.length} devices are on the asset list.` });
  }

  // 6. Internet.
  const pub = o.flows.filter((f) => o.hosts.some((h) => h.public && (h.ip === f.src || h.ip === f.dst)));
  r.push(pub.length
    ? { id: 6, outcome: "fail", note: `Traffic to or from the internet: ${fmtHosts(pub.map((f) => `${f.src} → ${f.dst}:${f.dport} (${f.proto})`))}.` }
    : { id: 6, outcome: empty ? "na" : "pass", note: "No traffic to public internet addresses." });

  // 7–8. Cleartext admin and remote access.
  const by = (names: string[]) => o.flows.filter((f) => names.includes(f.proto)).map((f) => `${f.proto} ${f.src} → ${f.dst}`);
  const clear = by(CLEARTEXT), remote = by(REMOTE);
  r.push(clear.length ? { id: 7, outcome: "fail", note: `${fmtHosts(clear)}.` } : { id: 7, outcome: "pass", note: "No Telnet, FTP, plain HTTP or SNMP." });
  r.push(remote.length ? { id: 8, outcome: "warn", note: `${fmtHosts(remote)}. Confirm each is the plant's approved, logged remote-access path.` } : { id: 8, outcome: "pass", note: "No remote-access sessions." });

  // 9. Restarts and file transfers.
  const rf = o.commands.filter((c) => c.kind === "restart" || c.kind === "file");
  r.push(rf.length
    ? { id: 9, outcome: "warn", note: `${fmtHosts(rf.map((c) => `${c.proto} ${c.code} ${c.src} → ${c.dst}`))}. Confirm each was planned maintenance.` }
    : { id: 9, outcome: "pass", note: "No restarts or file transfers." });

  // 10. Governance.
  const g = i.governance;
  const missing = [g.ciso !== "yes" && "CISO not confirmed", g.incidentReporting !== "yes" && "incident reporting to CERT-In / CSIRT-Power not confirmed", g.vendorEvidence !== "yes" && "vendor security evidence not on file"].filter(Boolean);
  const reg = i.capacityMw >= 50 ? `At ${i.capacityMw} MW the CEA Cyber Security Regulations, 2026 apply from 1 April 2027.` : `At ${i.capacityMw} MW the site is below the CEA 50 MW threshold.`;
  r.push({ id: 10, outcome: missing.length ? "warn" : "pass", note: `${reg} ${missing.length ? missing.join("; ") + "." : "CISO, incident reporting and vendor evidence confirmed."}` });

  const grade = gradeFor(r, SAFETY);
  return { results: r, grade, verdict: verdictOf(grade), uniformity: { score: null, spreadMv: null, label: null, outliers: [] } };
}
