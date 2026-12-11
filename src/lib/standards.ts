// The standards and protocols every CyberSafe check is assessed against, and what to do when a check fails.
// References are given at the level each document is organised by (provision, requirement or clause), and only
// where the mapping is direct. CyberSafe is a field assessment against these documents, not a certification under them.
import type { ProductCode } from "./report/bin.ts";

export interface Standard { id: string; name: string; issuer: string; scope: string }

export const STANDARDS: Standard[] = [
  { id: "AIS156", name: "AIS-156 Amendment 5, Clause 6.12", issuer: "MoRTH / ARAI (India)", scope: "Wireless BMS interfaces on L-category EV traction batteries" },
  { id: "EN303645", name: "ETSI EN 303 645", issuer: "ETSI (Europe, adopted widely)", scope: "Baseline cyber security for consumer IoT devices" },
  { id: "TEC31318", name: "TEC 31318:2021 Code of Practice for Securing Consumer IoT", issuer: "TEC, DoT (India)", scope: "Consumer IoT baseline, aligned with ETSI EN 303 645" },
  { id: "IEC62443", name: "IEC 62443-4-2", issuer: "IEC", scope: "Technical security requirements for industrial automation components" },
  { id: "OCPP", name: "OCPP 2.0.1 Part 2 / OCPP 1.6 Security Whitepaper", issuer: "Open Charge Alliance", scope: "Charger-to-CMS security profiles 1–3" },
  { id: "CEA2026", name: "CEA (Cyber Security in Power Sector) Regulations, 2026", issuer: "Central Electricity Authority (India)", scope: "Power-sector OT; mandatory from 1 April 2027 for sites of 50 MW and above" },
  { id: "ISO11898", name: "ISO 11898-1", issuer: "ISO", scope: "CAN data link layer" },
  { id: "J1939", name: "SAE J1939 (-21, -73, -81)", issuer: "SAE International", scope: "Heavy-vehicle networks: transport, diagnostics, address claiming" },
  { id: "ISO15765", name: "ISO 15765-4 / SAE J1979", issuer: "ISO / SAE", scope: "OBD-II diagnostics on CAN" },
  { id: "ISO14229", name: "ISO 14229-1 (UDS)", issuer: "ISO", scope: "Unified diagnostic services, incl. SecurityAccess" },
  { id: "SECOC", name: "AUTOSAR SecOC", issuer: "AUTOSAR", scope: "Authentication of in-vehicle bus messages" },
  { id: "ISO21434", name: "ISO/SAE 21434", issuer: "ISO / SAE", scope: "Road-vehicle cybersecurity engineering (risk terms)" },
];
export const standardById = (id: string) => STANDARDS.find((s) => s.id === id)!;

export interface CheckMapping { refs: { std: string; ref: string }[]; remediation: string }

// ETSI EN 303 645 provision titles, 5.1–5.13.
const EN = {
  p51: { std: "EN303645", ref: "5.1 No universal default passwords" },
  p52: { std: "EN303645", ref: "5.2 Manage reports of vulnerabilities" },
  p53: { std: "EN303645", ref: "5.3 Keep software updated" },
  p55: { std: "EN303645", ref: "5.5 Communicate securely" },
  p56: { std: "EN303645", ref: "5.6 Minimize exposed attack surfaces" },
  p57: { std: "EN303645", ref: "5.7 Ensure software integrity" },
  p59: { std: "EN303645", ref: "5.9 Make systems resilient to outages" },
  p513: { std: "EN303645", ref: "5.13 Validate input data" },
};
const TEC = { std: "TEC31318", ref: "Provisions aligned with ETSI EN 303 645" };
const IEC = {
  cr11: { std: "IEC62443", ref: "CR 1.1 Human user identification and authentication" },
  cr21: { std: "IEC62443", ref: "CR 2.1 Authorization enforcement" },
  cr31: { std: "IEC62443", ref: "CR 3.1 Communication integrity" },
  cr34: { std: "IEC62443", ref: "CR 3.4 Software and information integrity" },
  cr41: { std: "IEC62443", ref: "CR 4.1 Information confidentiality" },
  cr51: { std: "IEC62443", ref: "CR 5.1 Network segmentation" },
  cr71: { std: "IEC62443", ref: "CR 7.1 Denial of service protection" },
  cr77: { std: "IEC62443", ref: "CR 7.7 Least functionality" },
};
const AIS = (item: string) => ({ std: "AIS156", ref: `Cl. 6.12: ${item}` });
const CEA = { std: "CEA2026", ref: "Applies to sites of 50 MW and above; field screening only below that" };

export const MAPPINGS: Record<ProductCode, Record<number, CheckMapping>> = {
  bms: {
    1: { refs: [AIS("discovery by an unauthorised device"), EN.p56], remediation: "Give each pack a non-default advertised name and stop advertising when no owner app is pairing." },
    2: { refs: [AIS("connection without authorization"), EN.p51, IEC.cr11], remediation: "Require bonded pairing with LE Secure Connections and a unique passkey per pack; refuse unbonded connections." },
    3: { refs: [AIS("reading of live data"), EN.p55, IEC.cr41], remediation: "Serve battery data only over an encrypted, bonded link, or encrypt and authenticate it at application level." },
    4: { refs: [AIS("change of configuration and protection thresholds"), EN.p51, IEC.cr21], remediation: "Lock factory/parameter mode behind a per-unit credential or dealer key, log every change, and disable it over BLE in the field." },
    5: { refs: [AIS("commanding of safety-critical functions (charge, discharge, contactor)"), IEC.cr21], remediation: "Reject MOSFET/contactor commands from unauthenticated clients; allow them only from an authenticated service tool." },
    6: { refs: [AIS("cell balancing and fault reset"), IEC.cr21], remediation: "Restrict balancing and fault-reset commands to authenticated service sessions and record each use." },
    7: { refs: [AIS("firmware read, write or update over the wireless interface"), EN.p53, EN.p57, IEC.cr34], remediation: "Disable DFU/OTA services in normal operation; accept only signed firmware through an authenticated update session." },
    8: { refs: [AIS("test conditions: 40–60% state of charge")], remediation: "Condition the pack to 40–60% SoC and repeat the test." },
    9: { refs: [AIS("test conditions: as-delivered configuration")], remediation: "Repeat with the pack exactly as delivered, without test-only hardening." },
    10: { refs: [AIS("manufacturer disclosure of chipset, profiles, services, pairing and commands"), EN.p52], remediation: "Obtain the complete disclosure from the REESS maker and attach it to the record." },
    11: { refs: [EN.p513, IEC.cr34], remediation: "Investigate the BMS's measurement chain; inconsistent readings can hide a fault or tampered data." },
  },
  ev_charger: {
    1: { refs: [EN.p51, EN.p56, TEC], remediation: "Secure the commissioning hotspot with WPA2/WPA3 and a unique per-unit key, or disable it after commissioning." },
    2: { refs: [EN.p55, EN.p56, IEC.cr41, IEC.cr77], remediation: "Disable Telnet and FTP; use SSH or HTTPS with per-unit credentials if remote maintenance is needed." },
    3: { refs: [EN.p51, EN.p55, IEC.cr11, IEC.cr21], remediation: "Require a unique admin login on the local web page and serve it only over HTTPS." },
    4: { refs: [EN.p56, IEC.cr77], remediation: "Close remote-management services not needed in operation, or restrict them to a management VLAN." },
    5: { refs: [IEC.cr21, IEC.cr51], remediation: "Expose Modbus only on an isolated load-management network, or put a firewall in front of it allowing only the energy manager." },
    6: { refs: [EN.p55, IEC.cr11], remediation: "Require broker authentication and TLS (port 8883); disable anonymous access." },
    7: { refs: [EN.p55, IEC.cr31], remediation: "Disable TLS 1.0/1.1, renew expired certificates and install certificates from a trusted CA." },
    8: { refs: [{ std: "OCPP", ref: "Security profiles: 2 (TLS + password) minimum, 3 (TLS + client certificate) preferred" }, EN.p55], remediation: "Move the charger to OCPP security profile 2 or 3 over wss:// on the CMS." },
    9: { refs: [EN.p56, IEC.cr77], remediation: "Reduce open services to those needed for charging and management." },
    10: { refs: [EN.p52, TEC], remediation: "Record the manufacturer disclosure and test the charger as delivered." },
  },
  bess_ems: {
    1: { refs: [EN.p56, IEC.cr51], remediation: "Remove open or WEP/WPA1 networks from site; put the EMS hotspot on WPA2/WPA3 with a unique key, or disable it." },
    2: { refs: [IEC.cr51, CEA], remediation: "Move Modbus, DNP3, IEC 104 and IEC 61850 traffic onto a separate control network with a firewall from IT and guest networks." },
    3: { refs: [IEC.cr21, IEC.cr51], remediation: "Restrict Modbus access to the EMS/SCADA host by firewall rules; Modbus itself has no authentication." },
    4: { refs: [EN.p55, IEC.cr11], remediation: "Require broker authentication and TLS; disable anonymous access." },
    5: { refs: [EN.p55, IEC.cr41, IEC.cr77], remediation: "Disable Telnet and FTP on site equipment." },
    6: { refs: [IEC.cr11, IEC.cr21, CEA], remediation: "Require unique logins on HMI and EMS pages and serve them over HTTPS." },
    7: { refs: [IEC.cr77, IEC.cr11, CEA], remediation: "Remove remote-desktop tools from site machines; use one hardened, logged remote-access path." },
    8: { refs: [IEC.cr31, EN.p55], remediation: "Disable old TLS versions and replace expired or self-signed certificates." },
    9: { refs: [EN.p52, CEA], remediation: "Record the integrator's disclosure and test the site as delivered." },
  },
  vehicle_can: {
    1: { refs: [{ std: "ISO11898", ref: "Bus monitoring (listen-only) mode" }], remediation: "Repeat the capture with the CAN controller in listen-only mode." },
    2: { refs: [{ std: "ISO21434", ref: "Attack surface at the diagnostic connector" }, IEC.cr51], remediation: "Fit a gateway between the diagnostic connector and the vehicle bus that passes only diagnostic traffic." },
    3: { refs: [{ std: "SECOC", ref: "Authenticated messages with freshness" }, { std: "ISO21434", ref: "Spoofing of in-vehicle messages" }], remediation: "Authenticate safety-relevant messages (AUTOSAR SecOC or equivalent)." },
    4: { refs: [{ std: "J1939", ref: "J1939-81 address claiming" }], remediation: "Identify the second node claiming the address; remove unknown devices from the bus." },
    5: { refs: [{ std: "ISO21434", ref: "Message injection" }, { std: "ISO11898", ref: "Frame timing" }], remediation: "Find the extra sender on the affected IDs; check aftermarket devices and the wiring." },
    6: { refs: [{ std: "J1939", ref: "J1939-73 DM13 stop/start broadcast" }], remediation: "Find which tool sent DM13; restrict which nodes are allowed to send it." },
    7: { refs: [{ std: "ISO15765", ref: "Diagnostic communication on CAN" }, { std: "ISO14229", ref: "Diagnostic services" }], remediation: "Remove unapproved dongles and tools from the diagnostic connector." },
    8: { refs: [IEC.cr71, { std: "ISO11898", ref: "Bus load" }], remediation: "Reduce bus load or split the network so a flood can't block safety messages." },
    9: { refs: [{ std: "ISO15765", ref: "SAE J1979 Mode 09 VIN" }, { std: "J1939", ref: "PGN 65260 Vehicle identification" }], remediation: "Investigate swapped or cloned ECUs; confirm the vehicle's identity with the OEM." },
    10: { refs: [{ std: "ISO14229", ref: "0x27 SecurityAccess before writes, routines and programming" }], remediation: "Require SecurityAccess (or authentication) for every write, reset, routine and reprogramming service." },
    11: { refs: [{ std: "ISO21434", ref: "Remote attack surface (telematics)" }, IEC.cr11], remediation: "Authenticate telematics commands end to end; hold fitted 4G CAN devices in hardware listen-only." },
    12: { refs: [{ std: "ISO21434", ref: "Assumptions and test conditions" }], remediation: "Record the OEM or fleet disclosure and test the vehicle as delivered." },
  },
};
