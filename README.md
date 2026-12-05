# Zipsure AI · Wireless security testing

Paid web app that tests connected energy equipment the way an unauthorised device would, grades it, and issues a **signed binary report (ZSR v3)** stored against the asset. Each report has a QR code that opens a public, signature-checked record.

| Product | How it is tested | Checks |
|---|---|---|
| EV battery BMS (2W/3W) | Web Bluetooth in the tester's browser | 11, aligned to **AIS-156 Amendment 5, Clause 6.12**; stored against the **BPAN** |
| EV charger on site | **Zipsure field agent** (`agent/`) on the site network, plus OCPP details from the CMS | 10 |
| BESS / EMS site under 50 MW | **Zipsure field agent** on the site network | 9 |

A browser can only do Bluetooth. Wi-Fi and network tests run in the field agent, a small Python program on a laptop or Raspberry Pi that pairs to an account and runs the tests queued in the web app. See `agent/README.md`.

Built for Zipbolt Innovations Pvt. Ltd. Next.js 15 (App Router) · PostgreSQL + Prisma · Tailwind CSS 4 · Razorpay.

> Results are **pre-compliance findings**, not type approval and not an entry in the government BPAN registry. AIS-156's physical tests need an authorised test agency. The pass/fail criteria are Zipsure's own; check them against the final MoRTH text before quoting compliance to customers.

## What's in the app

| Area | Route | Who |
|---|---|---|
| Landing + pricing | `/` | Public |
| Sign in / sign up | `/login`, `/signup` | Public |
| Dashboard | `/dashboard` | Signed in |
| New test (4-step wizard) | `/tests/new` | Signed in |
| Reports list, search, filters | `/reports` | Own reports (admins see all) |
| Report detail, BIN download, print | `/reports/[id]` | Owner / admin |
| Battery Aadhaar history for one pack | `/packs/[bpan]` | Signed in |
| Field agents: pair, see status, revoke | `/agents` | Signed in |
| On-site test progress | `/jobs/[id]` | Owner / admin |
| Public QR record | `/r/[id]` | Anyone |
| Verify a BIN / QR / ID | `/verify` | Anyone |
| Plans, Razorpay checkout, credit ledger | `/billing` | Signed in |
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

### On-site tests (EV chargers, BESS / EMS)

1. Pair an agent: **Field agents → Make a pairing code**, then `zipsure-agent pair --server … --code …` on the laptop or Pi.
2. **New test → EV charger on site** (or BESS / EMS): asset ID, site, the LAN range to scan (private, /24 at most), the asset's IPs, its hotspot SSID or BLE name, OCPP transport and security profile from the CMS (chargers) or which network the agent is on (BESS), the manufacturer disclosure, and written authorization.
3. On site, `zipsure-agent run` picks the job up, shows the scope and asks the tester to type `yes`, then probes read-only and uploads.
4. The server validates the upload, grades it (`src/lib/products/charger.ts`, `bess.ts`), charges one credit, signs the report and links it to the job. The job page then opens the report.

Agent API: `POST /api/agent/pair`, `POST /api/agent/jobs/next`, `POST /api/agent/jobs/[id]/result` (bearer token, stored server-side only as a SHA-256 hash). Web API: `POST /api/agents/pairing-code`, `POST /api/jobs`, `GET|DELETE /api/jobs/[id]`.

**EV charger checks:** commissioning hotspot/BLE · cleartext admin (Telnet/FTP) · local web admin *(safety-critical)* · remote management (SSH, TR-069, VNC, RDP, UPnP) · Modbus TCP read *(safety-critical)* · MQTT anonymous · TLS · OCPP link security profile *(safety-critical)* · attack surface · default config and disclosure.

**BESS / EMS checks:** wireless entry points · control protocols exposed (Modbus, DNP3, IEC 104, IEC 61850 MMS, BACnet, OPC UA) *(safety-critical)* · Modbus read *(safety-critical)* · MQTT · cleartext admin · web HMI *(safety-critical)* · remote access · TLS · default config and disclosure. Sites of 50 MW and above fall under the CEA Cyber Security in Power Sector Regulations, 2026 (from 1 April 2027); this screening is not that audit.

The Zeflash sensors on chargers keep their own SIM link to AWS and are not used for these scans. Comparing Zeflash readings with OCPP meter values from the CMS is a separate, planned server-side check.

### BMS support

`src/lib/bms/jbd.ts` speaks the JBD / Xiaoxiang smart-BMS protocol (service `FF00`), common on e-rickshaw and 2W packs. To add a brand, write an adapter that returns the same `Observations` object (see `ble.ts`). The grading code doesn't change.

### ZSR binary report (`src/lib/report/bin.ts`)

Version 3 adds a product-type byte and a free-form asset ID; version 2 (battery-only) files still verify. Little-endian payload (verdict, grade, BPAN, report ID, telemetry, per-cell mV, temperatures, test outcomes, OEM/model/tester/key ID), then a **SHA-256** of the payload, then an **Ed25519 signature** over payload + hash. Public key: `GET /api/public-key`. Signed BINs: `GET /api/reports/[id]/bin`. Verification: `POST /api/verify` (raw bytes) checks the hash, the signature and the stored record.

## Run locally

```bash
cp .env.example .env              # fill DATABASE_URL, AUTH_SECRET
npm install
npm run keys:generate >> .env     # report-signing key pair (then tidy .env)
npm run db:push                   # create tables
SEED_ADMIN_EMAIL=you@zipsureai.com SEED_ADMIN_PASSWORD='a-long-password' npm run db:seed
npm run dev                       # http://localhost:3000
npm test                          # BMS protocol, grading, BIN/signature, and charger/BESS grading on real agent output
npm run test:agent                # agent: scope guard, parsers, probes against lab devices
```

Web Bluetooth works on `localhost` and on HTTPS origins only.

## Deploy on zipsureai.com (AWS EC2, next to Safe Scan)

1. PostgreSQL: Amazon RDS (or Postgres on the box). Set `DATABASE_URL`.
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
