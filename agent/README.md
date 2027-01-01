# Zipsure field agent

Runs Zipsure AI's on-site tests for products a browser can't reach: **EV chargers**, **Wi-Fi and connected devices** (solar dongles, ACs, appliances, meters, gateways, Zeflash), **BESS / EMS sites under 50 MW**, **grid-scale plants of 50 MW and above** (listen-only, on a mirror port), and **EV cars and e-buses over CAN** (listen-only). It pairs to a Zipsure account, picks up tests queued in the web app, asks the tester on site to confirm, probes, and uploads what it saw. The server grades it and issues the signed report.

Pure Python standard library (3.9+). Runs on a laptop (Linux, Windows, macOS) or a Raspberry Pi. Bluetooth scanning needs the optional `bleak` package.

Easiest: paste one command on the laptop. It is the same for every laptop, with no code to copy:

```sh
curl -fsSL https://zipsureai.com/cybersafe/install.sh | sh        # macOS, Linux
irm https://zipsureai.com/cybersafe/install.ps1 | iex              # Windows PowerShell
```

It installs the agent in `~/.zipsure-agent` and starts it. If the laptop isn't connected yet, it opens `/connect/<code>` in the browser: check the code matches the terminal and click **Connect** (over SSH, open the printed link on a phone). Running it again updates the agent. While running, the agent tells the app which private network the laptop is on and which devices are in its ARP cache (read locally, nothing is sent on the network), so the test form can be pre-filled.

By hand:

```bash
pip install "zipsure-agent @ git+https://github.com/ziptraxtech/bms-test.git#subdirectory=agent"
# Bluetooth scanning: pip install "zipsure-agent[ble] @ git+https://github.com/ziptraxtech/bms-test.git#subdirectory=agent"
# From a checkout of this repo: pip install ./agent
zipsure-agent connect --server https://zipsureai.com/cybersafe   # click Connect in the browser
# No browser anywhere? zipsure-agent pair --server https://zipsureai.com/cybersafe --code ABCD2345  (Field agents → Other ways)
zipsure-agent run              # on site: polls every 10 s, asks "Run this test on this site now?" before each job
```

Other commands: `zipsure-agent status`, `zipsure-agent scan --scope 192.168.1.0/24 --targets 192.168.1.20 --out obs.json` (offline scan, no server), `zipsure-agent lab` (mock devices for training).

## What it does on site

1. **Scope check.** Only RFC 1918 private ranges and link-local addresses, at most one /24 per job, targets inside the scope. Anything else is refused before a packet is sent, even if the server asked for it.
2. **Discovery.** TCP connect to 12 common ports on each address (no ICMP, so no admin rights needed).
3. **Per-device probes** on 23 ports used by chargers, PCS/BMS gateways and EMS gear:
   - banners for FTP, SSH and Telnet
   - `GET /` on web ports, with no credentials and redirects not followed (detects login forms, Basic auth, HTTPS redirects)
   - TLS handshakes: version, cipher, certificate verification result, whether TLS 1.0/1.1 is still accepted. When a device refuses a modern handshake, the agent retries once with old protocols and ciphers: success means the device only speaks outdated TLS (`modernRefused`); a second refusal is recorded as `handshakeRefused` (often a client certificate is required), and the report says the encryption could not be inspected rather than passing it
   - Modbus TCP: *Read Device Identification* and *Read Holding Registers* (one register). **Never a write.**
   - MQTT: CONNECT with no username, read CONNACK, DISCONNECT. No subscribe or publish.
4. **Radio listen.** Lists Wi-Fi networks (nmcli, netsh or system_profiler) and Bluetooth advertisers. Connects to nothing.

It **never** writes to a device, tries passwords, sends exploit payloads, or scans outside the job's scope.

## Vehicle CAN (cars, e-buses, trucks)

Hardware: a CAN adapter on SocketCAN (Raspberry Pi CAN HAT or a USB-CAN adapter such as candleLight) on Linux. Put it in listen-only mode first; the agent refuses to capture otherwise:

```bash
sudo ip link set can0 down
sudo ip link set can0 type can bitrate 250000 listen-only on    # 500000 for most cars' OBD-II
sudo ip link set can0 up
zipsure-agent run                                              # picks up the vehicle job queued in the web app
zipsure-agent run --capture zeflash-export.log                 # for jobs that import a Zeflash or logger capture
```

Offline: `zipsure-agent can-capture --iface can0 --seconds 120 --out cap.log`, `zipsure-agent can-analyze --file cap.log --bitrate 250000 --listen-only`, and `zipsure-agent can-demo --vehicle ebus|car` for simulated training captures.

Passive analysis decodes SAE J1939 (PGN, source address, address claims, DM1/DM13, multi-packet VIN and component ID) and 11/29-bit OBD-II / UDS traffic (ISO 15765-4), estimates bus load and flags timing anomalies. The optional on-site reads use only the whitelist in `zipsure_agent/can/diag.py`, after a second confirmation, and never in `--yes` mode. Zeflash: see `zeflash/README.md`.

## Files

| File | Role |
|---|---|
| `zipsure_agent/scope.py` | Scope guard (mirrors `src/lib/products/scope.ts` on the server) |
| `zipsure_agent/probes.py` | Port scan and the HTTP / TLS / Modbus / MQTT probes |
| `zipsure_agent/radio.py` | Wi-Fi and Bluetooth listing |
| `zipsure_agent/runner.py` | Job → observations JSON |
| `zipsure_agent/api.py` | Pairing, polling, upload; token stored with 0600 permissions |
| `zipsure_agent/lab.py` | Mock "open" and "hardened" chargers on 127.0.0.2 / 127.0.0.3 |
| `zipsure_agent/can/` | CAN: candump format, SocketCAN listen-only capture, J1939 decoding, passive analysis, whitelisted diagnostic reads, simulated buses |
| `zipsure_agent/plant/` | Grid plants: pcap/pcapng reader, listen-only AF_PACKET capture (no send path), Modbus / DNP3 / IEC 104 command decoding, simulated plant captures |
| `zeflash/` | ESP32-S3 TWAI listen-only reference and the capture contract for Zeflash |

## Tests

```bash
cd agent && python -m unittest discover -s tests -v   # lab tests need permission to bind low ports (root or a container)
```

The observations the lab produces are saved as `tests/fixtures/lab-site.json` in the web app, where `npm test` grades them with the real charger and BESS checklists.

## The Android app later

The agent talks to these endpoints: `POST /api/agent/connect` and `/api/agent/connect/poll` (or `POST /api/agent/pair` with a one-time code), `POST /api/agent/jobs/next`, `POST /api/agent/jobs/{id}/result`, and the job's scope and observations JSON. An Android app can implement the same contract (with native Wi-Fi scan, BLE and TCP sockets) without any server change.

## Grid-scale plants (listen-only)

```
sudo ip link set eth1 up                       # the mirror-port interface: up, but no IP address
sudo zipsure-agent run                         # picks up the plant job queued in the web app and listens
zipsure-agent run --capture plant.pcap         # or analyse a capture the plant team took (tcpdump / Wireshark)
zipsure-agent plant-analyze --file plant.pcap --masters 10.10.0.5   # offline summary
zipsure-agent plant-demo --out demo.pcap [--secure]                 # simulated capture for training
```

The plant module only reads from its socket; there is no transmit path. The interface's transmit counter is compared before and after, and any packets the operating system sent are reported (and fail the "passive capture" check).
