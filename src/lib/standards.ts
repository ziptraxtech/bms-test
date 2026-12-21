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
  { id: "IEC62443_33", name: "IEC 62443-3-3", issuer: "IEC", scope: "System security requirements for industrial control networks" },
  { id: "IEC62351", name: "IEC 62351 (parts 3, 5, 8)", issuer: "IEC", scope: "Security for power-system protocols: TLS for IEC 104 / MMS / DNP3, authentication, role-based access" },
  { id: "IEC62053", name: "IEC 62053-21 / -22", issuer: "IEC", scope: "Accuracy classes of static active-energy meters (class 1 = ±1%)" },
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
const CEA50 = (ref: string) => ({ std: "CEA2026", ref });
const SR = (ref: string) => ({ std: "IEC62443_33", ref });
const P62351 = (ref: string) => ({ std: "IEC62351", ref });
const OCPP = (ref: string) => ({ std: "OCPP", ref });
const p54 = { std: "EN303645", ref: "5.4 Securely store sensitive security parameters" };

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
    11: { refs: [OCPP("Security events and role-based access to remote commands"), IEC.cr21], remediation: "Restrict Reset, UnlockConnector, ChangeConfiguration and UpdateFirmware in the CMS to named operators, with approval and an audit log." },
    12: { refs: [OCPP("SignedUpdateFirmware (2.0.1, 1.6 security extension)"), EN.p53, EN.p57, IEC.cr34], remediation: "Push firmware only as signed updates and have the charger verify the manufacturer signature before installing." },
  },
  charger_crosscheck: {
    1: { refs: [OCPP("MeterValues and transaction data")], remediation: "Export the OCPP log and the Zeflash readings for the same transaction and repeat." },
    2: { refs: [OCPP("Time synchronisation (Heartbeat / BootNotification currentTime)"), EN.p513], remediation: "Sync the charger's clock from the CMS and Zeflash from NTP, then repeat." },
    3: { refs: [{ std: "IEC62053", ref: "Accuracy classes 1 and 2" }, OCPP("Energy.Active.Import.Register"), EN.p513], remediation: "Investigate the charger's meter and firmware; recalibrate or replace the meter and re-bill affected sessions." },
    4: { refs: [EN.p513], remediation: "Check the charger's metering chain and the CT/shunt wiring." },
    5: { refs: [EN.p513], remediation: "Check voltage sensing on the charger and the Zeflash clamp position." },
    6: { refs: [EN.p513], remediation: "Check current sensing; a persistent offset points at a miscalibrated or replaced sensor." },
    7: { refs: [OCPP("Energy.Active.Import.Register is monotonic"), IEC.cr34], remediation: "Treat as possible tampering: pull the charger's event log, check for firmware changes and lock the meter configuration." },
    8: { refs: [OCPP("Offline queueing of MeterValues"), EN.p59], remediation: "Check the charger's connectivity and that it queues and resends readings after an outage." },
  },
  iot_device: {
    1: { refs: [EN.p51, EN.p56, TEC], remediation: "Protect the setup hotspot with WPA2/WPA3 and a unique per-unit key, and turn it off once setup is done." },
    2: { refs: [EN.p51, TEC, IEC.cr11], remediation: "Give every unit its own password (printed on the label) or use app pairing; never one default for all units." },
    3: { refs: [EN.p56, IEC.cr77], remediation: "Close Telnet, FTP and debug services; leave only what operation needs." },
    4: { refs: [EN.p55, IEC.cr41], remediation: "Serve the local page and MQTT only over TLS." },
    5: { refs: [EN.p55, IEC.cr21], remediation: "Require authentication for every local command interface, including Modbus gateways and MQTT." },
    6: { refs: [EN.p55, p54], remediation: "Use TLS 1.2+ to the cloud and validate the server certificate (pin the CA)." },
    7: { refs: [EN.p53, EN.p57], remediation: "Sign firmware images and verify the signature on the device before installing; deliver over HTTPS." },
    8: { refs: [EN.p53, EN.p52], remediation: "Update to a firmware version without published vulnerabilities before deployment." },
    9: { refs: [EN.p52, EN.p53, TEC], remediation: "Publish a vulnerability disclosure contact and the minimum period of security updates." },
    10: { refs: [EN.p513], remediation: "Investigate the measurement chain; implausible readings can hide a fault or tampering." },
    11: { refs: [p54, IEC.cr11], remediation: "Provision a unique certificate or key per device in secure storage; never share one across the fleet." },
    12: { refs: [EN.p56, IEC.cr51], remediation: "Move SIMs to a private APN with no public IP; reach devices only through the cloud." },
    13: { refs: [EN.p57, p54], remediation: "Enable secure boot and lock or remove JTAG and serial consoles in production units." },
    14: { refs: [EN.p52, TEC], remediation: "Record the manufacturer disclosure and test the device as delivered." },
  },
  grid_plant: {
    1: { refs: [SR("SR 7.1 Denial of service protection: assessment must not disturb operation")], remediation: "Repeat from a mirror (SPAN) port or a capture file; the agent must not transmit." },
    2: { refs: [SR("SR 2.1 Authorization enforcement"), CEA50("Access control to critical systems")], remediation: "Block commands from anything but the SCADA / EMS masters at the firewall; investigate the unauthorized source now." },
    3: { refs: [P62351("Part 5: authentication for IEC 104 and DNP3 (DNP3 SA)"), SR("SR 3.1 Communication integrity")], remediation: "Enable DNP3 Secure Authentication or IEC 62351 security, or isolate the segment so only the masters can reach the devices." },
    4: { refs: [P62351("Part 3: TLS profiles; part 4: MMS"), SR("SR 4.1 Information confidentiality")], remediation: "Move to TLS-secured variants (IEC 62351-3) where devices support them; otherwise isolate and monitor the segment." },
    5: { refs: [SR("SR 7.8 Control system component inventory"), CEA50("Asset inventory")], remediation: "Identify each unknown device; add it to the asset list or remove it." },
    6: { refs: [SR("SR 5.1 Network segmentation; SR 5.2 Zone boundary protection"), CEA50("Segregation of OT from internet")], remediation: "Block all internet traffic from the control network; route vendor access through a monitored DMZ." },
    7: { refs: [SR("SR 4.1 Information confidentiality"), SR("SR 7.7 Least functionality")], remediation: "Disable Telnet, FTP, plain HTTP and SNMP v1/v2c on OT devices." },
    8: { refs: [SR("SR 1.13 Access via untrusted networks"), CEA50("Remote access controls")], remediation: "Allow remote access only through one hardened, logged jump host with multi-factor login." },
    9: { refs: [SR("SR 3.4 Software and information integrity")], remediation: "Match every restart and file transfer to a change ticket; investigate any that weren't planned." },
    10: { refs: [CEA50("CISO, incident reporting to CERT-In / CSIRT-Power, vendor security evidence")], remediation: "Name a CISO, set up incident reporting to CERT-In and CSIRT-Power, and collect vendor security evidence before 1 April 2027." },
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
