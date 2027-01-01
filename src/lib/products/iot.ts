// Wi-Fi and connected devices: solar inverter dongles and dataloggers, smart ACs and HVAC, refrigerators and home
// appliances, smart meters and IoT gateways, cellular telematics sensors such as Zeflash, and home storage or
// inverter-UPS batteries with a Wi-Fi module. One checklist, built on the ETSI EN 303 645 / TEC 31318 provisions.
// The field agent measures what is visible on the local network and over the air; what it can't see (the cloud link,
// firmware signing, secure boot, the SIM) is taken from manufacturer evidence and marked as declared in the report.
import { gradeFor, verdictOf, type TestDef } from "../bms/suite.ts";
import type { Evaluation, TestResult } from "../bms/types.ts";
import {
  CLEARTEXT_ADMIN, OT_PROTOCOLS, REMOTE_ACCESS, disclosureCheck, fmtHosts, sentence, tlsFindings, wifiCheck,
  type SiteHost, type SiteInputs, type SiteObservations,
} from "./site.ts";

export const IOT_CATEGORIES = {
  solar_dongle: "Solar inverter Wi-Fi dongle or datalogger",
  hvac: "Smart AC or HVAC unit",
  appliance: "Refrigerator or home appliance",
  smart_meter: "Smart meter",
  gateway: "IoT gateway",
  telematics: "Cellular sensor or telematics unit (e.g. Zeflash)",
  home_storage: "Home storage battery or inverter-UPS",
} as const;
export type IotCategory = keyof typeof IOT_CATEGORIES;

export type YesNo = "yes" | "no" | "unknown";
export interface IotEvidence {
  uniquePassword: YesNo; // unique per-device password or no password-based login at all
  cloudTls: YesNo; // cloud link uses TLS and validates the server certificate
  signedOta: YesNo; // firmware updates are signed and delivered over HTTPS
  firmwareVersion: string;
  advisories: "none" | "found" | "not_checked"; // firmware version looked up in public advisories
  vdpUrl: string; // where to report vulnerabilities
  supportUntil: string; // stated end of security updates, YYYY-MM-DD
  readingsPlausible: "yes" | "no" | "not_checked"; // compared with a reference instrument
  perDeviceCert: YesNo; // cellular: unique certificate or key per device
  privateApn: YesNo; // cellular: private APN, no public IP
  secureBoot: YesNo; // secure boot on, debug ports (JTAG/UART) locked
}

export interface IotInputs extends SiteInputs {
  deviceCategory: IotCategory;
  connectivity: { wifi: boolean; lan: boolean; ble: boolean; cellular: boolean };
  evidence: IotEvidence;
}

export const IOT_TESTS: TestDef[] = [
  { id: 1, group: "Access", title: "Setup hotspot and Bluetooth", description: "Is the setup hotspot open, on weak security, or still broadcasting after setup?" },
  { id: 2, group: "Access", title: "Universal default or hard-coded login", description: "Does the local app or web page open with no login, or with a password shared by every unit?", safetyCritical: true },
  { id: 3, group: "Access", title: "Open services", description: "Telnet, FTP, SSH, web admin, MQTT or Modbus TCP listening on the device." },
  { id: 4, group: "Integrity", title: "Local control sent unencrypted", description: "Logins or commands over plain HTTP or MQTT without TLS." },
  { id: 5, group: "Command", title: "Local commands accepted without login", description: "Read-only probe: does the device answer Modbus, MQTT or its web page with no authentication?", safetyCritical: true },
  { id: 6, group: "Integrity", title: "Cloud link uses TLS and checks certificates", description: "Device-to-cloud link encrypted and the server certificate validated. Weak TLS seen on the device also counts." },
  { id: 7, group: "Integrity", title: "Signed firmware updates over HTTPS", description: "Updates are signed by the maker and delivered over an authenticated channel." },
  { id: 8, group: "Integrity", title: "Firmware checked against public advisories", description: "Firmware version recorded and looked up in public vulnerability advisories." },
  { id: 9, group: "Conditions", title: "Vulnerability contact and support period", description: "A published place to report vulnerabilities, and a stated end date for security updates." },
  { id: 10, group: "Integrity", title: "Readings plausible", description: "Energy, power or temperature readings agree with a reference instrument." },
  { id: 11, group: "Access", title: "Unique identity per device", description: "Cellular units: each device has its own certificate or key for the cloud link." },
  { id: 12, group: "Access", title: "Private APN, no public IP", description: "Cellular units: the SIM is on a private APN and the device can't be reached from the internet." },
  { id: 13, group: "Integrity", title: "Secure boot and locked debug ports", description: "Only signed firmware boots; JTAG and serial consoles are disabled or locked." },
  { id: 14, group: "Conditions", title: "Default configuration and disclosure", description: "Tested as delivered; manufacturer disclosure recorded." },
];
const SAFETY = IOT_TESTS.filter((t) => t.safetyCritical).map((t) => t.id);

const declared = (v: YesNo, id: number, yes: string, no: string, unknown: string, noOutcome: "fail" | "warn" = "fail"): TestResult =>
  v === "yes" ? { id, outcome: "pass", note: `${yes} (declared by the manufacturer).` }
    : v === "no" ? { id, outcome: noOutcome, note: `${no} (declared by the manufacturer).` }
    : { id, outcome: "warn", note: unknown };

/** Network services that count as exposure on a consumer or field device. */
const DEVICE_SERVICES: Record<number, string> = { ...CLEARTEXT_ADMIN, ...REMOTE_ACCESS, ...OT_PROTOCOLS, 80: "HTTP admin", 8080: "HTTP admin", 1883: "MQTT", 8883: "MQTT/TLS" };

/** Embedded web servers that no longer get security fixes, matched on the HTTP Server header.
 *  A banner is a strong hint, not proof (vendors can patch quietly or fake it), so a match is a warning. */
export const END_OF_LIFE_SERVERS: { re: RegExp; why: string }[] = [
  { re: /^Boa\/0\.9/i, why: "Boa web server, unmaintained since 2005" },
  { re: /^RomPager\/(?:[0-3]\.|4\.(?:[0-2]\d|3[0-3])\b)/i, why: "RomPager before 4.34, affected by the Misfortune Cookie flaw (CVE-2014-9222)" },
];

export function endOfLifeServers(hosts: SiteHost[]): string[] {
  const seen = new Map<string, { ports: number[]; why: string }>();
  for (const h of hosts) for (const p of h.http) {
    const hit = p.server && END_OF_LIFE_SERVERS.find((e) => e.re.test(p.server!));
    if (!hit) continue;
    const key = `${p.server} on ${h.ip}`;
    const e = seen.get(key) ?? { ports: [], why: hit.why };
    e.ports.push(p.port);
    seen.set(key, e);
  }
  return [...seen].map(([k, e]) => `${k} port ${e.ports.join(", ")} (${e.why})`);
}

export function evaluateIot(o: SiteObservations, inputs: IotInputs, today = new Date()): Evaluation {
  const named = o.hosts.filter((h) => h.isTarget);
  const hosts: SiteHost[] = named.length ? named : o.hosts;
  const reachable = hosts.some((h) => h.openPorts.length);
  const ev = inputs.evidence;
  const at = (xs: string[]) => fmtHosts(xs);
  const r: TestResult[] = [];

  // 1. Setup hotspot.
  r.push(wifiCheck(1, o, inputs.assetSsid, inputs.assetBleName));

  // 2. Default login: what the agent saw first, then the maker's declaration.
  const pages = hosts.flatMap((h) => h.http.filter((p) => p.status !== null).map((p) => ({ ...p, ip: h.ip })));
  const openPages = pages.filter((p) => p.status === 200 && !p.loginForm && !p.basicAuth && !p.redirectsToHttps && !p.loginHint);
  const hintedPages = pages.filter((p) => p.status === 200 && !p.loginForm && !p.basicAuth && p.loginHint);
  if (openPages.length) r.push({ id: 2, outcome: "fail", note: `The device's web page opens with no login on ${at(openPages.map((p) => `${p.ip}:${p.port}`))}.` });
  else r.push(declared(ev.uniquePassword, 2, "Each unit has its own password, or no password login exists", "Every unit ships with the same default password",
    pages.some((p) => p.loginForm || p.basicAuth) ? "The web page asks for a login; whether the password is unique per unit is not evidenced."
      : hintedPages.length ? "The web page appears to draw its login with JavaScript; whether the password is unique per unit is not evidenced."
      : pages.length ? "A web page was found, but its login could not be seen; whether the password is unique per unit is not evidenced."
      : "No local login page found; whether the app uses a per-unit password is not evidenced."));

  // 3. Open services.
  const svc = hosts.flatMap((h) => h.openPorts.filter((p) => DEVICE_SERVICES[p.port]).map((p) => ({ name: DEVICE_SERVICES[p.port], port: p.port, at: `${DEVICE_SERVICES[p.port]} on ${h.ip}:${p.port}` })));
  const cleartext = svc.filter((s) => CLEARTEXT_ADMIN[s.port]);
  if (!reachable) r.push({ id: 3, outcome: "na", note: "No network service of the device was reachable from the agent." });
  else if (cleartext.length) r.push({ id: 3, outcome: "fail", note: `Cleartext admin service: ${at(cleartext.map((s) => s.at))}.` });
  else if (svc.length) r.push({ id: 3, outcome: "warn", note: `Services listening: ${at(svc.map((s) => s.at))}. Close what isn't needed in operation.` });
  else r.push({ id: 3, outcome: "pass", note: "No admin, remote-access or control services listening." });

  // 4. Unencrypted local control.
  const plainLogin = pages.filter((p) => !p.tls && !p.redirectsToHttps && (p.loginForm || p.basicAuth));
  const plainPages = pages.filter((p) => !p.tls && !p.redirectsToHttps);
  const tlsF = tlsFindings(hosts);
  const mqttRefused = hosts.flatMap((h) => h.mqtt.filter((m) => m.handshakeRefused).map((m) => `${h.ip}:${m.port}`));
  const plainMqtt = hosts.flatMap((h) => h.mqtt.filter((m) => !m.tls).map((m) => `${h.ip}:${m.port}`));
  if (!reachable) r.push({ id: 4, outcome: "na", note: "No local service to check." });
  else if (plainLogin.length) r.push({ id: 4, outcome: "fail", note: `Login sent over plain HTTP on ${at(plainLogin.map((p) => `${p.ip}:${p.port}`))}: anyone on the network can read the password.` });
  else if (plainPages.length || plainMqtt.length)
    r.push({ id: 4, outcome: "warn", note: [plainPages.length && `plain HTTP on ${at(plainPages.map((p) => `${p.ip}:${p.port}`))}`, plainMqtt.length && `MQTT without TLS on ${at(plainMqtt)}`].filter(Boolean).join("; ") + "." });
  else if (tlsF.legacy.length || tlsF.oldCiphers.length)
    r.push({ id: 4, outcome: "warn", note: `Local services are encrypted, but with outdated TLS on ${at([...tlsF.legacy, ...tlsF.oldCiphers])}.` });
  else if (tlsF.uninspected.length || mqttRefused.length)
    r.push({ id: 4, outcome: "warn", note: `Encrypted services on ${at([...new Set([...tlsF.uninspected, ...mqttRefused])])} refused the agent's TLS handshake, so their encryption could not be inspected.` });
  else r.push({ id: 4, outcome: "pass", note: "Local services use TLS." });

  // 5. Commands without login (read-only probes).
  const modbus = hosts.filter((h) => h.modbus?.readOk).map((h) => h.ip);
  const anonMqtt = hosts.flatMap((h) => h.mqtt.filter((m) => m.anonymousAccepted).map((m) => `${h.ip}:${m.port}`));
  const open5 = [...modbus.map((ip) => `Modbus registers read on ${ip}`), ...anonMqtt.map((x) => `MQTT accepted an anonymous client on ${x}`), ...openPages.map((p) => `web page with no login on ${p.ip}:${p.port}`)];
  if (!reachable) r.push({ id: 5, outcome: "na", note: "No local control interface was reachable." });
  else if (open5.length) r.push({ id: 5, outcome: "fail", note: `${at(open5)}. Read-only probe; nothing was changed.` });
  else if (hintedPages.length) r.push({ id: 5, outcome: "warn", note: `The web page on ${at(hintedPages.map((p) => `${p.ip}:${p.port}`))} appears to draw its login with JavaScript, so the agent could not confirm it. Tester to check that settings need a password.` });
  else r.push({ id: 5, outcome: "pass", note: "Every local interface found asked for authentication or refused the probe." });

  // 6. Cloud link TLS; weak TLS seen locally overrides the declaration.
  const weakTls = [tlsF.legacy.length && `TLS 1.0/1.1 accepted on ${at(tlsF.legacy)}`, tlsF.oldCiphers.length && `only outdated ciphers on ${at(tlsF.oldCiphers)}`,
    tlsF.expired.length && `expired certificate on ${at(tlsF.expired)}`].filter(Boolean);
  if (weakTls.length) r.push({ id: 6, outcome: "fail", note: `Weak TLS seen locally, so the cloud link can't be assumed safe: ${weakTls.join("; ")}.` });
  else r.push(declared(ev.cloudTls, 6, "Cloud link uses TLS and validates the server certificate", "Cloud link is unencrypted or does not validate certificates",
    "The cloud link was not evidenced. The agent can't see inside it; ask the maker or capture the device's traffic."));

  // 7. Signed OTA.
  r.push(declared(ev.signedOta, 7, "Firmware updates are signed and delivered over HTTPS", "Firmware updates are not signed", "Firmware update signing was not evidenced."));

  // 8. Firmware vs advisories.
  const fw = ev.firmwareVersion.trim();
  const eol = endOfLifeServers(hosts);
  if (fw && ev.advisories === "found") r.push({ id: 8, outcome: "fail", note: `Firmware ${fw} has published vulnerabilities. Update before deployment.` });
  else if (eol.length) r.push({ id: 8, outcome: "warn", note: `Outdated software seen: ${eol.join("; ")}. Check the maker's latest firmware.` });
  else if (!fw) r.push({ id: 8, outcome: "warn", note: "Firmware version not recorded." });
  else if (ev.advisories === "none") r.push({ id: 8, outcome: "pass", note: `Firmware ${fw}: no public advisories found.` });
  else r.push({ id: 8, outcome: "warn", note: `Firmware ${fw} recorded but not checked against public advisories.` });

  // 9. Vulnerability contact and support period.
  const until = /^\d{4}-\d{2}-\d{2}$/.test(ev.supportUntil) ? new Date(ev.supportUntil + "T00:00:00Z") : null;
  if (until && until < today) r.push({ id: 9, outcome: "fail", note: `Security updates ended on ${ev.supportUntil}.` });
  else if (ev.vdpUrl.trim() && until) r.push({ id: 9, outcome: "pass", note: `Vulnerabilities reported via ${ev.vdpUrl.trim()}; security updates until ${ev.supportUntil}.` });
  else r.push({ id: 9, outcome: "warn", note: sentence([!ev.vdpUrl.trim() && "no vulnerability contact published", !until && "no support end date stated"].filter((x): x is string => !!x)) });

  // 10. Readings.
  r.push(ev.readingsPlausible === "yes" ? { id: 10, outcome: "pass", note: "Readings agreed with a reference instrument." }
    : ev.readingsPlausible === "no" ? { id: 10, outcome: "fail", note: "Readings disagreed with a reference instrument: a fault or tampered data." }
    : { id: 10, outcome: "na", note: "Readings were not compared with a reference instrument." });

  // 11–12. Cellular only.
  if (inputs.connectivity.cellular) {
    r.push(declared(ev.perDeviceCert, 11, "Each device has its own certificate or key", "Devices share one certificate or key", "Per-device identity was not evidenced."));
    r.push(declared(ev.privateApn, 12, "SIM on a private APN with no public IP", "SIM has a public IP or uses a public APN", "APN and IP exposure were not evidenced."));
  } else {
    r.push({ id: 11, outcome: "na", note: "No cellular link." }, { id: 12, outcome: "na", note: "No cellular link." });
  }

  // 13. Secure boot.
  r.push(declared(ev.secureBoot, 13, "Secure boot on and debug ports locked", "Unsigned firmware boots or debug ports are open", "Secure boot and debug-port locking were not evidenced."));

  // 14. Disclosure.
  r.push(disclosureCheck(14, inputs));

  const grade = gradeFor(r, SAFETY);
  return { results: r, grade, verdict: verdictOf(grade), uniformity: { score: null, spreadMv: null, label: null, outliers: [] } };
}
