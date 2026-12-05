# Zipsure field agent

Runs Zipsure AI's on-site wireless and network tests for products a browser can't reach: **EV chargers** and **BESS / EMS sites under 50 MW**. It pairs to a Zipsure account, picks up tests queued in the web app, asks the tester on site to confirm, probes, and uploads what it saw. The server grades it and issues the signed report.

Pure Python standard library (3.9+). Runs on a laptop (Linux, Windows, macOS) or a Raspberry Pi. Bluetooth scanning needs the optional `bleak` package.

```bash
pip install ./agent            # or: pip install "./agent[ble]" for Bluetooth scanning
zipsure-agent pair --server https://zipsureai.com/cybersafe --code ABCD2345   # code from Zipsure → Field agents
zipsure-agent run              # on site: polls every 10 s, asks "Run this test on this site now?" before each job
```

Other commands: `zipsure-agent status`, `zipsure-agent scan --scope 192.168.1.0/24 --targets 192.168.1.20 --out obs.json` (offline scan, no server), `zipsure-agent lab` (mock devices for training).

## What it does on site

1. **Scope check.** Only RFC 1918 private ranges and link-local addresses, at most one /24 per job, targets inside the scope. Anything else is refused before a packet is sent, even if the server asked for it.
2. **Discovery.** TCP connect to 12 common ports on each address (no ICMP, so no admin rights needed).
3. **Per-device probes** on 23 ports used by chargers, PCS/BMS gateways and EMS gear:
   - banners for FTP, SSH and Telnet
   - `GET /` on web ports, with no credentials and redirects not followed (detects login forms, Basic auth, HTTPS redirects)
   - TLS handshakes: version, certificate verification result, whether TLS 1.0/1.1 is still accepted
   - Modbus TCP: *Read Device Identification* and *Read Holding Registers* (one register). **Never a write.**
   - MQTT: CONNECT with no username, read CONNACK, DISCONNECT. No subscribe or publish.
4. **Radio listen.** Lists Wi-Fi networks (nmcli, netsh or system_profiler) and Bluetooth advertisers. Connects to nothing.

It **never** writes to a device, tries passwords, sends exploit payloads, or scans outside the job's scope.

## Files

| File | Role |
|---|---|
| `zipsure_agent/scope.py` | Scope guard (mirrors `src/lib/products/scope.ts` on the server) |
| `zipsure_agent/probes.py` | Port scan and the HTTP / TLS / Modbus / MQTT probes |
| `zipsure_agent/radio.py` | Wi-Fi and Bluetooth listing |
| `zipsure_agent/runner.py` | Job → observations JSON |
| `zipsure_agent/api.py` | Pairing, polling, upload; token stored with 0600 permissions |
| `zipsure_agent/lab.py` | Mock "open" and "hardened" chargers on 127.0.0.2 / 127.0.0.3 |

## Tests

```bash
cd agent && python -m unittest discover -s tests -v   # lab tests need permission to bind low ports (root or a container)
```

The observations the lab produces are saved as `tests/fixtures/lab-site.json` in the web app, where `npm test` grades them with the real charger and BESS checklists.

## The Android app later

The agent talks to four endpoints: `POST /api/agent/pair`, `POST /api/agent/jobs/next`, `POST /api/agent/jobs/{id}/result`, and the job's scope and observations JSON. An Android app can implement the same contract (with native Wi-Fi scan, BLE and TCP sockets) without any server change.
