# ZipsureAI CyberSafe · Energy device security testing

Paid web app, for individuals (B2C) and businesses (B2B), that tests energy equipment the way an unauthorised device would, grades it, issues a **signed binary report (ZSR v3)** stored against the asset, and produces **standards-mapped audit reports**. Each report has a QR code that opens a public, signature-checked record. Served at `https://zipsureai.com/cybersafe`.

| Product | How it is tested | Checks |
|---|---|---|
| EV battery BMS (2W/3W) | Web Bluetooth in the tester's browser | 11, aligned to **AIS-156 Amendment 5, Clause 6.12**; stored against the **BPAN** |
| EV charger on site | **Zipsure field agent** (`agent/`) on the site network, plus OCPP details from the CMS | 10 |
| BESS / EMS site under 50 MW | **Zipsure field agent** on the site network | 9 |
| EV car or e-bus / truck (CAN) | **Zipsure field agent** with a CAN adapter (listen-only), or a **Zeflash** listen-only capture | 12, built on ISO 11898, SAE J1939, ISO 15765-4 / SAE J1979, ISO 14229 |

A browser can only do Bluetooth. Wi-Fi and network tests run in the field agent, a small Python program on a laptop or Raspberry Pi that pairs to an account and runs the tests queued in the web app. See `agent/README.md`.

Built for Zipbolt Innovations Pvt. Ltd. Next.js 15 (App Router) · Clerk (sign-in) · Neon Postgres + Prisma · Tailwind CSS 4 · Razorpay.

> Results are **pre-compliance findings**, not type approval and not an entry in the government BPAN registry. AIS-156's physical tests need an authorised test agency. The pass/fail criteria are Zipsure's own; check them against the final MoRTH text before quoting compliance to customers.

## What's in the app

| Area | Route | Who |
|---|---|---|
| Landing + pricing | `/` | Public |
| Sign in / sign up (Clerk, email verified by code) | `/sign-in`, `/sign-up` | Public |
| Profile: mobile number, EV brand and model, account type | `/onboarding` (edit: `?edit=1`) | Signed in; required before any test, free or paid |
| Dashboard | `/dashboard` | Signed in |
| New test (4-step wizard) | `/tests/new` | Signed in |
| Reports list, search, filters | `/reports` | Own reports (admins see all) |
| Report detail, BIN download, print | `/reports/[id]` | Owner / admin |
| Battery Aadhaar history for one pack | `/packs/[bpan]` | Signed in |
| Field agents: pair, see status, revoke | `/agents` | Signed in |
| On-site test progress | `/jobs/[id]` | Owner / admin |
| Public QR record | `/r/[id]` | Anyone |
| Verify a BIN / QR / ID | `/verify` | Anyone |
| Free wireless test, report unlocks, credit packs, annual plans (business accounts) | `/billing` | Signed in |
| Audit report for one test (plan or ₹999 unlock) | `/reports/[id]/audit` | Owner / admin |
| Portfolio audit across assets | `/audits` | Business plans / admin |
| Accounts, credits, roles, payments | `/admin` | Admins |

### Test wizard

1. **Pack**: BPAN typed or read from the pack's QR with the phone camera (or a photo); category, OEM, BMS model, tester.
2. **Authorization**: required owner/manufacturer authorization; as-delivered config; "never paired" device; manufacturer disclosure (chipset, profiles, services, pairing method, command list).
3. **Connect & run**: live BMS over Web Bluetooth (1 credit), or one of three simulator packs (free). Live progress per check.
4. **Review & issue**: preview grade and pack health, then the server re-grades, signs and stores the report.

### The 11 checks (`src/lib/bms/suite.ts`)

| # | Check | Result logic |
|---|---|---|
| C1 | Discovery by an unauthorised device | Warn on factory-default name |
| C2 | Connection without authorization | Fail if no PIN/passkey |
| C3 | Live data read without authorization | Fail if V/I/T/SoC readable |
| C4 | Configuration / threshold access *(safety-critical)* | Fail if factory mode accepted (closed again without saving) |
| C5 | Charge/discharge & contactor command *(safety-critical)* | Fail if MOSFET command accepted (re-sends current state; skipped if a FET is off) |
| C6 | Cell balancing & fault reset | Warn if disclosed; verified on the bench |
| C7 | Firmware read/write/OTA *(safety-critical)* | Fail if a DFU/OTA service is exposed |
| C8 | Test condition: SoC 40–60% | Warn outside range |
| C9 | Test condition: default configuration | Warn if not confirmed |
| C10 | Manufacturer disclosure complete | Warn on missing items |
| C11 | Data plausibility | Cell sum vs pack voltage within 2%, sane temperatures |

Grade: **D** any safety-critical fail · **C** any other fail · **B** warnings only · **A** clean. Verdict: A = FIT, B = CONDITIONAL, C/D = UNFIT. Pack uniformity score (0–100) comes from cell-voltage spread, following the earlier Zipsure brief; its thresholds still need calibrating on known-good packs.

### Audit reports, plans and billing

Every test gives a signed **fitness report** (pass/fail per check, QR record). The **audit report** (`/reports/[id]/audit`) turns it into a client-ready document:
executive summary and overall risk, scope and method, a **standards coverage** table, every finding with severity (Critical = failed safety-critical check, High = other fail, Medium = warning), the standards it maps to and a recommended fix, a prioritised remediation plan, and the signed evidence. Print → Save as PDF.

The **portfolio audit** (`/audits`, business plans) combines the latest report per asset over a period: grade spread, issues recurring across assets, standards coverage and an asset table linking to each audit.

Standards mapped (`src/lib/standards.ts`): AIS-156 Amd 5 Cl. 6.12 · ETSI EN 303 645 (provisions 5.1–5.13) · TEC 31318:2021 · IEC 62443-4-2 (CR 1.1, 2.1, 3.1, 3.4, 4.1, 5.1, 7.1, 7.7) · OCPP 2.0.1 Part 2 / 1.6 security profiles · CEA Cyber Security Regulations 2026 · ISO 11898-1 · SAE J1939-21/-73/-81 · ISO 15765-4 / SAE J1979 · ISO 14229-1 · AUTOSAR SecOC · ISO/SAE 21434. A unit test fails if any check of any product lacks a mapping or a remediation. CyberSafe is a field assessment against these documents, not a certification under them.

Pricing is split by account type, chosen at sign-up (sample prices, excl. GST, `src/lib/plans.ts`).

**Free trial, any account: one wireless test, once**

| | What you get |
|---|---|
| Free: 1 live test per account, one time only (not renewed), used only when the account has no credits | Wireless tests only: BMS over Bluetooth, or a charger / BESS site's Wi-Fi and Bluetooth exposure. Results report shows the overall verdict and the wireless checks (`FREE_CHECKS`: BMS C1–C3, C7; charger C1; BESS C1); every other check shows "Locked" (`Report.tier = "free"`) |
| Unlock that report: ₹499 individual / ₹999 business | All check results, measured data, signed file, public QR record and the audit report |
| Paid only | Vehicle CAN tests, more live tests (credits or a plan), audits, portfolio reports. Simulators stay free |

**Businesses: regulatory, insurance and Battery Aadhaar reporting**

| | What you get |
|---|---|
| CyberSafe Business: ₹99,999 / year | 150 tests, audits with every test, portfolio audits, unlimited agents, GST invoice |
| CyberSafe Enterprise: ₹2,99,999 / year | 600 tests, as Business |
| Credit packs: 10 / 50 / 250 tests for ₹4,999 / ₹19,999 / ₹79,999 | Full report per live test; credits don't expire |
| Single audit report: ₹999 | Audit for one report, without a plan |

How a live test is paid for is decided in one place, `chargeDecision()` (unit-tested): admins and simulator runs are free; credits are used first (full report); without credits, a wireless product gets the one-time free test; every later test, monthly or ad hoc, needs credits or a plan; anything else is refused. An annual plan does not open the audit of a free test; free tests join the portfolio only once unlocked. The order API refuses annual plans for individual accounts. A free-tier report's `/r/<id>` page and `/api/reports/<id>/bin` stay closed until the owner unlocks it. Annual plans are one-time Razorpay payments for a year; renewing early adds a year from the current end date. For invoiced customers, admins start a plan from **Admin → Add credits / annual plan**. Run `npx prisma db push` after upgrading: it adds `Report.tier`.

### On-site tests (EV chargers, BESS / EMS, connected devices)

1. Pair an agent: **Field agents → Make a pairing code**, then `zipsure-agent pair --server … --code …` on the laptop or Pi.
2. **New test → EV charger on site** (or BESS / EMS): asset ID, site, the LAN range to scan (private, /24 at most), the asset's IPs, its hotspot SSID or BLE name, OCPP transport and security profile from the CMS (chargers) or which network the agent is on (BESS), the manufacturer disclosure, and written authorization.
3. On site, `zipsure-agent run` picks the job up, shows the scope and asks the tester to type `yes`, then probes read-only and uploads.
4. The server validates the upload, grades it (`src/lib/products/charger.ts`, `bess.ts`), charges one credit, signs the report and links it to the job. The job page then opens the report.

Agent API: `POST /api/agent/pair`, `POST /api/agent/jobs/next`, `POST /api/agent/jobs/[id]/result` (bearer token, stored server-side only as a SHA-256 hash). Web API: `POST /api/agents/pairing-code`, `POST /api/jobs`, `GET|DELETE /api/jobs/[id]`.

**EV charger checks:** commissioning hotspot/BLE · cleartext admin (Telnet/FTP) · local web admin *(safety-critical)* · remote management (SSH, TR-069, VNC, RDP, UPnP) · Modbus TCP read *(safety-critical)* · MQTT anonymous · TLS · OCPP link security profile *(safety-critical)* · attack surface · default config and disclosure.

**BESS / EMS checks:** wireless entry points · control protocols exposed (Modbus, DNP3, IEC 104, IEC 61850 MMS, BACnet, OPC UA) *(safety-critical)* · Modbus read *(safety-critical)* · MQTT · cleartext admin · web HMI *(safety-critical)* · remote access · TLS · default config and disclosure. Sites of 50 MW and above fall under the CEA Cyber Security in Power Sector Regulations, 2026 (from 1 April 2027); this screening is not that audit.

**From the CMS (chargers):** two more checks are answered from the charger's CMS: remote commands (reset, unlock, configuration, firmware) need an authorized, logged operator *(safety-critical)*, and firmware is pushed as signed updates (OCPP `SignedUpdateFirmware`).

The Zeflash sensors on chargers keep their own SIM link to AWS and are not used for these scans; they feed the two-channel cross-check below.

### Charger two-channel cross-check (Zeflash vs OCPP)

Zeflash measures a charging session with its own sensors and reports over its own SIM; the charger reports its meter to the CMS as OCPP MeterValues. The channels share nothing, so a disagreement exposes a faulty or tampered meter. **New test → Charger two-channel cross-check**: upload the charger's OCPP log (1.6 or 2.0.1: raw `MeterValues` CALL frames, JSON lines, or exports with `meterValue` entries) and the Zeflash CSV (`timestamp` plus any of `energy_wh`/`energy_kwh`, `power_w`/`power_kw`, `voltage_v`, `current_a`), or run the built-in honest / tampered sample sessions (free, marked simulated). The server parses and grades both files (`POST /api/crosscheck`, `src/lib/products/crosscheck.ts`); nothing graded in the browser is trusted.

**The 8 checks:** same session on both channels · clocks agree · energy delivered agrees *(safety-critical; billing)* · power · voltage · current · meter register never goes backwards *(safety-critical; rollback = reset or tampering)* · no missing readings while charging. Tolerances live in one place, `TOLERANCES` in `crosscheck.ts` (energy: pass ≤ 2%, fail > 5%).

### Wi-Fi and connected devices (EN 303 645 / TEC 31318)

One checklist for solar inverter Wi-Fi dongles and dataloggers, smart ACs and HVAC, refrigerators and appliances, smart meters, IoT gateways, cellular sensors such as **Zeflash itself**, and home storage or inverter-UPS batteries with a Wi-Fi module. The field agent measures what's visible on the local network and over the air (the scope may be blank for SIM-only units: then it checks only the setup hotspot and Bluetooth); what it can't see is taken from manufacturer evidence and marked *declared* in the report. "Not evidenced" is a warning, never a pass.

**The 14 checks** (`src/lib/products/iot.ts`): setup hotspot and Bluetooth · universal default or hard-coded login *(safety-critical)* · open services · local control unencrypted · local commands without login *(safety-critical; read-only probe)* · cloud link TLS with certificate checks · signed firmware over HTTPS · firmware vs public advisories · vulnerability contact and support period · readings plausible vs a reference meter · unique identity per device (cellular) · private APN, no public IP (cellular) · secure boot and locked debug ports · default config and disclosure.

### Grid-scale BESS and solar plants (50 MW+), listen-only

The CEA Cyber Security in Power Sector Regulations, 2026 apply to these sites from 1 April 2027. Here the agent **never transmits**: it listens on a mirror (SPAN) port or a tap (`source: live`, Linux, root; the interface should have no IP address, and its transmit counter is checked before and after) or reads a `.pcap` / `.pcapng` the plant team took (`zipsure-agent run --capture plant.pcap`). It decodes Modbus TCP, DNP3 and IEC 60870-5-104 commands (write, operate/setpoint, restart, file transfer) and identifies IEC 61850 MMS, OPC UA, BACnet, the IEC 62351 TLS variants, cleartext admin, remote access and internet traffic.

**The 10 checks** (`src/lib/products/plant.ts`): passive capture · commands from unauthorized sources *(safety-critical)* · unauthenticated control commands · control protocols without TLS · unknown devices vs the asset list · internet traffic from the control network *(safety-critical)* · cleartext admin protocols · remote access in use · restarts and file transfers · governance (CISO, incident reporting to CERT-In / CSIRT-Power, vendor evidence) and CEA applicability. It is field evidence for that work, not the CEA audit.

Offline: `zipsure-agent plant-analyze --file plant.pcap --masters 10.10.0.5`, and `zipsure-agent plant-demo [--secure]` writes a simulated capture (marked in the file so its report says SIMULATED).

### Home storage and inverter-UPS batteries

The Bluetooth battery test has a fourth pack use, **Home storage or inverter-UPS** (category `S` in the report file). Such packs may use their serial instead of a BPAN, and their reports are framed against the consumer IoT baseline rather than AIS-156. E-bus, car and e-truck packs (categories M and N) give per-pack evidence for fleets. Only JBD/Xiaoxiang-protocol BMS are read today; other BLE BMS families need their protocol added to `src/lib/bms/`.

### Vehicle CAN tests (EV cars, e-buses, trucks)

A field assessment from the vehicle's CAN bus using international standards: ISO 11898 (CAN), SAE J1939 (buses and trucks), ISO 15765-4 and SAE J1979 (OBD-II on CAN), ISO 14229 (UDS), with ISO/SAE 21434 terms. It is not a type approval and not a UN R155 / AIS-189 certification.

**How it captures.** The agent refuses to start unless the CAN controller is in **listen-only** mode, so it never acknowledges or transmits a frame. Hardware: a Raspberry Pi CAN HAT or a USB-CAN adapter on SocketCAN, at the OBD-II port (cars, usually 500 kbit/s) or the J1939 diagnostic connector (buses and trucks, usually 250 kbit/s). Zeflash devices can capture the same way over their SIM link; see `agent/zeflash/`.

**Optional on-site reads.** With the tester at the vehicle, parked, ignition on, and a second confirmation, the agent sends a fixed whitelist of read-only requests: OBD-II Mode 01 PID 00 and Mode 09 PID 02 (VIN), UDS ReadDataByIdentifier F190 (VIN) in the default session, and J1939 Requests for PGN 65260 (VIN) and 65259 (component ID), plus the ISO-TP flow-control frames needed to receive answers. Anything else is refused in code: no writes, session changes, security access, resets, routines or code clearing. Never over 4G.

**The 12 checks** (`src/lib/products/vehicle.ts`): listen-only capture · gateway isolation at the access point *(safety-critical)* · message authentication (SecOC, from disclosure) *(safety-critical)* · J1939 address-claim conflicts *(safety-critical)* · timing anomalies (injection) · bus-silencing DM13 · diagnostic traffic in normal operation and UDS write services · bus load headroom · VIN consistency · diagnostic write protection (from disclosure) *(safety-critical)* · telematics and fitted 4G CAN devices · test conditions.

**Limits.** Message meaning beyond standard J1939 PGNs and OBD-II needs the OEM's DBC files. Authentication and write protection come from disclosure, because they can't be proven from passive traffic and Zipsure never probes writes.

### BMS support

`src/lib/bms/jbd.ts` speaks the JBD / Xiaoxiang smart-BMS protocol (service `FF00`), common on e-rickshaw and 2W packs. To add a brand, write an adapter that returns the same `Observations` object (see `ble.ts`). The grading code doesn't change.

### ZSR binary report (`src/lib/report/bin.ts`)

Version 3 adds a product-type byte and a free-form asset ID; version 2 (battery-only) files still verify. Little-endian payload (verdict, grade, BPAN, report ID, telemetry, per-cell mV, temperatures, test outcomes, OEM/model/tester/key ID), then a **SHA-256** of the payload, then an **Ed25519 signature** over payload + hash. Public key: `GET /api/public-key`. Signed BINs: `GET /api/reports/[id]/bin`. Verification: `POST /api/verify` (raw bytes) checks the hash, the signature and the stored record.

## Run locally

```bash
cp .env.example .env              # fill Neon DATABASE_URL + DIRECT_URL, Clerk keys, ADMIN_EMAILS
npm install
npm run keys:generate >> .env     # report-signing key pair (then tidy .env)
npm run db:push                   # create tables in Neon (uses DIRECT_URL)
npm run db:seed                   # optional: promote ADMIN_EMAILS that already have accounts
npm run dev                       # http://localhost:3000
npm test                          # BMS protocol, grading, BIN/signature, and charger/BESS grading on real agent output
npm run test:agent                # agent: scope guard, parsers, probes against lab devices, CAN analysis and diagnostic whitelist
```

Web Bluetooth works on `localhost` and on HTTPS origins only.

### Accounts: Clerk sign-in, profile in Neon

Every test, including the one-time free test, needs an account: sign in with **email via Clerk** (verified by a one-time code), then complete **/onboarding** with a **mobile number** (one account per number, stored as E.164), **EV brand and model**, and individual / business. Pages redirect to `/sign-in` or `/onboarding` until that is done (`requireUser`); API routes return 401 (`currentUser` only returns completed profiles); `chargeDecision()` refuses a test without a complete profile as a last check. The free test is counted per account **and** per mobile number (`Report.trialPhone`), so a new account on the same number can't take it again.

Clerk dashboard settings:
1. **User & authentication → Email**: on, required, verify with email code. Password or email-code sign-in, your choice.
2. **Phone number**: optional in Clerk. The app collects the number on /onboarding; if the user also verified it in Clerk, `phoneVerified` is set (shown to admins). Turn on "required" with SMS verification if you want every number verified (check Clerk's SMS coverage and pricing for India first).
3. **Paths**: sign-in `/cybersafe/sign-in`, sign-up `/cybersafe/sign-up`, after sign-up `/cybersafe/onboarding` (already set by the env vars).
4. **Webhooks**: endpoint `https://zipsureai.com/cybersafe/api/webhooks/clerk`, events `user.updated` and `user.deleted`, secret into `CLERK_WEBHOOK_SIGNING_SECRET`. Deleted users are anonymised; their issued reports stay verifiable.
5. Admins: list emails in `ADMIN_EMAILS`; they get the admin role when they complete onboarding.

Neon: create a project (pick the region nearest your users), a database `cybersafe`, and copy the **pooled** connection string to `DATABASE_URL` and the **direct** one to `DIRECT_URL` (both with `sslmode=require`). Prisma uses the direct one for `db push` / migrations. Existing rows from the old password login (if any) need `UPDATE "User" SET "clerkId" = 'legacy_' || id;` before `db push`; they are linked to Clerk by email at onboarding.

## Deploy on zipsureai.com (AWS EC2, next to Safe Scan)

1. Database: Neon (above). Set `DATABASE_URL` and `DIRECT_URL`. Clerk: set the keys and add `zipsureai.com` as the production domain in Clerk.
2. Build and run: `docker build -t zipsure-bms . && docker run -d --env-file .env -p 3000:3000 zipsure-bms`, then `npx prisma migrate deploy` (or `db push`) once.
3. Serve it at **https://zipsureai.com/cybersafe**: on the existing ALB add a listener rule for path `/cybersafe*` forwarding to this container's target group (or an Nginx `location /cybersafe { proxy_pass http://127.0.0.1:3000; }`). Don't strip the path: the app is built with `basePath: "/cybersafe"` (`NEXT_PUBLIC_BASE_PATH`). **HTTPS is required** for Bluetooth and the camera.
4. Set `APP_URL` and `NEXT_PUBLIC_APP_URL` to `https://zipsureai.com/cybersafe`. They are baked into every report QR, so set them before issuing real reports.
5. Razorpay: add keys to `.env`; create a webhook to `https://zipsureai.com/cybersafe/api/webhooks/razorpay` for `payment.captured` and `payment.failed` with `RAZORPAY_WEBHOOK_SECRET`.
6. Keep `REPORT_SIGNING_PRIVATE_KEY` in AWS Secrets Manager or SSM Parameter Store rather than a plain file. Losing it means old reports still verify (the public key is enough), but new ones need a new key ID.

## Known limits

- **Browsers**: Web Bluetooth runs in Chrome/Edge on Android, Windows, macOS, ChromeOS. **iPhone Safari has no Web Bluetooth.** iOS testers need the Bluefy browser, or a Capacitor build of this UI with `@capacitor-community/bluetooth-le`.
- **C2 relies on the tester's answer** about the PIN prompt, because browsers don't expose pairing state.
- **Observations come from the tester's device.** The server re-grades them, but it cannot prove they weren't edited before upload. That's acceptable for workshop screening; for lab-grade evidence, run the test from a managed device or the native app.
- **Write probes are deliberate.** C4 and C5 send commands because Clause 6.12 asks whether commands are accepted. They are built to leave the BMS unchanged. Run them only with recorded authorization.
- One signing key at a time (`REPORT_KEY_ID`); add a key table before rotating.
