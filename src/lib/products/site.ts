// What the Zipsure field agent reports from a site, and the tester's inputs from the web form.
// Pure types and helpers (no zod) so the evaluators can be unit-tested with plain Node.
import type { Disclosure, TestResult } from "../bms/types.ts";

export interface OpenPort { port: number; service: string; banner?: string }
export interface HttpProbe { port: number; tls: boolean; status: number | null; server?: string; title?: string; loginForm: boolean; basicAuth: boolean; redirectsToHttps: boolean; legacyTlsOnly?: boolean;
  /** No password field in the HTML, but the page mentions a login or is a script shell: the login is probably drawn by JavaScript. */
  loginHint?: boolean; error?: string }
/** modernRefused: only answered once the agent offered old protocols or ciphers. handshakeRefused: refused even then
 *  (often a client certificate is required), so nothing about its encryption could be inspected. */
export interface TlsProbe { port: number; version?: string; cipher?: string; certExpired?: boolean; selfSigned?: boolean; legacyAccepted?: boolean;
  modernRefused?: boolean; handshakeRefused?: boolean; error?: string }
export interface ModbusProbe { port: number; reachable: boolean; readOk: boolean; deviceId?: string; exceptionCode?: number }
export interface MqttProbe { port: number; tls: boolean; anonymousAccepted: boolean; returnCode?: number; handshakeRefused?: boolean }

export interface SiteHost {
  ip: string;
  isTarget: boolean;
  openPorts: OpenPort[];
  http: HttpProbe[];
  tls: TlsProbe[];
  modbus: ModbusProbe | null;
  mqtt: MqttProbe[];
}

export interface WifiNetwork { ssid: string; security: string; bssid?: string; signal?: number }
export interface BleDevice { name: string; address: string; rssi?: number }

export interface SiteObservations {
  agent: { version: string; platform: string };
  simulated: boolean;
  startedAt: string;
  finishedAt: string;
  scope: string;
  targets: string[];
  wifi: { supported: boolean; networks: WifiNetwork[] };
  ble: { supported: boolean; devices: BleDevice[] };
  hosts: SiteHost[];
  errors: string[];
}

/** Filled in by the tester on the web form when the job is created. */
export interface SiteInputs {
  assetId: string;
  siteName: string;
  oem: string;
  model: string;
  tester: string;
  disclosure: Disclosure;
  defaultConfig: boolean;
  /** SSID or BLE name the asset itself broadcasts, if any (its commissioning hotspot). */
  assetSsid: string;
  assetBleName: string;
  /** EV chargers: the charger's link to its CMS, as shown in the CMS. */
  ocpp?: {
    transport: "wss" | "ws" | "unknown"; securityProfile: 0 | 1 | 2 | 3 | null;
    /** From the CMS: remote commands (reset, unlock, change configuration, firmware) need an authorized, logged operator. */
    remoteCommandAuth?: "yes" | "no" | "unknown";
    /** From the CMS: firmware is pushed as signed updates (OCPP 2.0.1 / 1.6 security extension SignedUpdateFirmware). */
    signedFirmware?: "yes" | "no" | "unknown";
  };
  /** BESS: which network the agent was plugged into. */
  testerNetwork?: "ot" | "it_or_guest";
}

export const CLEARTEXT_ADMIN: Record<number, string> = { 21: "FTP", 23: "Telnet", 513: "rlogin" };
export const REMOTE_ACCESS: Record<number, string> = { 22: "SSH", 3389: "RDP", 5900: "VNC", 5938: "TeamViewer", 7070: "AnyDesk", 7547: "TR-069", 1900: "UPnP" };
export const OT_PROTOCOLS: Record<number, string> = { 502: "Modbus TCP", 20000: "DNP3", 2404: "IEC 60870-5-104", 102: "IEC 61850 MMS", 47808: "BACnet", 4840: "OPC UA" };

export const portsOf = (h: SiteHost) => h.openPorts.map((p) => p.port);
export const fmtHosts = (items: string[]) => (items.length > 4 ? `${items.slice(0, 4).join(", ")} and ${items.length - 4} more` : items.join(", "));

export function disclosureCheck(id: number, inputs: SiteInputs): TestResult {
  const d = inputs.disclosure;
  const missing = Object.entries({ chipset: d.chipset, profiles: d.profiles, services: d.services, "pairing method": d.pairingMethod, commands: d.commands })
    .filter(([, v]) => !v?.trim()).map(([k]) => k);
  const issues = [...(inputs.defaultConfig ? [] : ["default configuration not confirmed"]), ...(missing.length ? [`disclosure missing: ${missing.join(", ")}`] : [])];
  return { id, outcome: issues.length ? "warn" : "pass", note: issues.length ? sentence(issues) : "As-delivered configuration confirmed; all five disclosure items recorded." };
}

/** Finds weak or open Wi-Fi. With a named SSID it judges that network; otherwise it reports the site at large. */
export function wifiCheck(id: number, o: SiteObservations, ssid: string, bleName: string): TestResult {
  if (!o.wifi.supported && !o.ble.supported) return { id, outcome: "na", note: "The agent's machine could not scan Wi-Fi or Bluetooth." };
  const weak = (s: string) => /open|none|wep|^wpa1?$|wpa\(1\)|wpa1/i.test(s.trim()) || s.trim() === "" || s.trim() === "--";
  const own = ssid ? o.wifi.networks.filter((n) => n.ssid === ssid) : [];
  const ble = bleName ? o.ble.devices.filter((d) => d.name === bleName) : [];
  if (own.length) {
    const sec = own[0].security || "open";
    if (weak(sec)) return { id, outcome: "fail", note: `"${ssid}" broadcasts with ${sec || "no"} security.` };
    return { id, outcome: ble.length ? "warn" : "pass", note: `"${ssid}" uses ${sec}.` + (ble.length ? ` Also advertises over Bluetooth as "${bleName}".` : "") };
  }
  const openNearby = o.wifi.networks.filter((n) => weak(n.security)).map((n) => n.ssid || "(hidden)");
  if (ble.length) return { id, outcome: "warn", note: `Advertises over Bluetooth as "${bleName}"; check pairing with the BMS-style test.` };
  if (openNearby.length) return { id, outcome: "warn", note: `Open or weak Wi-Fi on site: ${fmtHosts(openNearby)}.` + (ssid ? ` "${ssid}" was not seen.` : "") };
  return { id, outcome: "pass", note: ssid ? `"${ssid}" was not broadcasting; no open Wi-Fi seen on site.` : "No open or weak Wi-Fi seen on site." };
}

/** Sorts TLS probes into what they show. Only "inspected" probes can support a pass. */
export function tlsFindings(hosts: SiteHost[]) {
  const probes = hosts.flatMap((h) => h.tls.map((t) => ({ ...t, ip: h.ip, at: `${h.ip}:${t.port}` })));
  const inspected = probes.filter((t) => t.version);
  const ats = (xs: typeof probes) => xs.map((t) => t.at);
  return {
    probes, inspected,
    legacy: ats(inspected.filter((t) => t.legacyAccepted)),
    oldCiphers: ats(inspected.filter((t) => t.modernRefused && !t.legacyAccepted)),
    expired: ats(inspected.filter((t) => t.certExpired)),
    selfSigned: ats(inspected.filter((t) => t.selfSigned)),
    uninspected: ats(probes.filter((t) => !t.version)),
  };
}

export function tlsCheck(id: number, hosts: SiteHost[]): TestResult {
  const f = tlsFindings(hosts);
  if (!f.probes.length) return { id, outcome: "na", note: "No TLS services found." };
  const fails = [f.legacy.length && `TLS 1.0/1.1 accepted on ${fmtHosts(f.legacy)}`,
    f.oldCiphers.length && `only outdated ciphers accepted on ${fmtHosts(f.oldCiphers)}`,
    f.expired.length && `expired certificate on ${fmtHosts(f.expired)}`].filter(Boolean);
  if (fails.length) return { id, outcome: "fail", note: fails.join("; ") + "." };
  const warns = [f.selfSigned.length && `self-signed certificate on ${fmtHosts(f.selfSigned)}; clients cannot tell it from an impostor`,
    f.uninspected.length && `${fmtHosts(f.uninspected)} refused the agent's TLS handshake even with older settings, so its encryption and certificate could not be checked (it may require a client certificate)`].filter(Boolean);
  if (warns.length) return { id, outcome: "warn", note: warns.join("; ") + "." };
  return { id, outcome: "pass", note: `${f.inspected.length} TLS service(s) use TLS 1.2+ with valid certificates.` };
}

export function webAdminCheck(id: number, hosts: SiteHost[], label: string): TestResult {
  const pages = hosts.flatMap((h) => h.http.filter((p) => p.status !== null).map((p) => ({ ...p, ip: h.ip })));
  if (!pages.length) return { id, outcome: "pass", note: `No ${label} exposed.` };
  const noLogin = pages.filter((p) => p.status === 200 && !p.loginForm && !p.basicAuth && !p.redirectsToHttps && !p.loginHint);
  const hinted = pages.filter((p) => p.status === 200 && !p.loginForm && !p.basicAuth && p.loginHint);
  const plain = pages.filter((p) => !p.tls && !p.redirectsToHttps);
  const at = (xs: typeof pages) => fmtHosts(xs.map((p) => `${p.ip}:${p.port}`));
  if (noLogin.length) return { id, outcome: "fail", note: `${label} opens with no login on ${at(noLogin)}. Tester to confirm settings are reachable.` };
  if (hinted.length) return { id, outcome: "warn", note: `${label} on ${at(hinted)} appears to draw its login with JavaScript, so the agent could not confirm it. Tester to check that settings need a password.` };
  if (plain.length) return { id, outcome: "warn", note: `${label} asks for a login but over plain HTTP on ${at(plain)}: passwords travel unencrypted.` };
  return { id, outcome: "pass", note: `${label} requires a login over HTTPS.` };
}

export function servicesCheck(id: number, hosts: SiteHost[], table: Record<number, string>, outcome: "fail" | "warn", what: string): TestResult {
  const hits = hosts.flatMap((h) => h.openPorts.filter((p) => table[p.port]).map((p) => `${table[p.port]} on ${h.ip}:${p.port}`));
  return hits.length ? { id, outcome, note: `${what}: ${fmtHosts(hits)}.` } : { id, outcome: "pass", note: `No ${what.toLowerCase()} found.` };
}

export function mqttCheck(id: number, hosts: SiteHost[]): TestResult {
  const probes = hosts.flatMap((h) => h.mqtt.map((m) => ({ ...m, ip: h.ip })));
  if (!probes.length) return { id, outcome: "pass", note: "No MQTT broker found." };
  const anon = probes.filter((m) => m.anonymousAccepted).map((m) => `${m.ip}:${m.port}`);
  if (anon.length) return { id, outcome: "fail", note: `MQTT broker accepts anonymous clients on ${fmtHosts(anon)}.` };
  const plain = probes.filter((m) => !m.tls).map((m) => `${m.ip}:${m.port}`);
  if (plain.length) return { id, outcome: "warn", note: `MQTT requires login but runs without TLS on ${fmtHosts(plain)}.` };
  return { id, outcome: "pass", note: "MQTT requires login over TLS." };
}

export function modbusRead(id: number, hosts: SiteHost[]): TestResult {
  const probes = hosts.filter((h) => h.modbus?.reachable).map((h) => ({ ...h.modbus!, ip: h.ip }));
  if (!probes.length) return { id, outcome: "pass", note: "No Modbus TCP service reachable." };
  const read = probes.filter((m) => m.readOk);
  if (read.length) {
    const ids = read.map((m) => `${m.ip}${m.deviceId ? ` (${m.deviceId})` : ""}`);
    return { id, outcome: "fail", note: `Registers read with no authentication on ${fmtHosts(ids)}. Modbus has no login, so anyone on this network could also write them. Read-only probe; nothing written.` };
  }
  return { id, outcome: "warn", note: `Modbus TCP reachable on ${fmtHosts(probes.map((m) => m.ip))} but refused the read (exception ${probes[0].exceptionCode ?? "?"}).` };
}

export const targetsOf = (o: SiteObservations) => o.hosts.filter((h) => h.isTarget);

/** Joins short findings into one note that starts with a capital: "No contact published; no end date stated." */
export const sentence = (parts: string[]) => { const t = parts.join("; "); return t.charAt(0).toUpperCase() + t.slice(1) + "."; };
