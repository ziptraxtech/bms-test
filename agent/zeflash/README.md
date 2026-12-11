# Zeflash CAN capture for Zipsure vehicle tests

Zeflash devices can capture a vehicle's CAN bus in **listen-only** mode over their own SIM link to AWS, and hand the capture to Zipsure for the vehicle checklist. They never transmit on the bus.

## Contract

| Item | Requirement |
|---|---|
| Controller mode | ESP32-S3 TWAI in `TWAI_MODE_LISTEN_ONLY` (see `can_listen_only.c`) |
| Hardware | Transceiver held in silent mode, or TXD not connected to any GPIO, so a firmware fault still can't transmit |
| Bitrate | 250 kbit/s (SAE J1939 buses and trucks) or 500 kbit/s (OBD-II on CAN, most cars) |
| Duration | 2–10 minutes with the vehicle awake; include a drive or a charge if the fleet allows |
| File format | candump log, one frame per line: `(unix.micro) can0 ID#HEX` (3 hex digits standard ID, 8 extended, `#R` for remote frames) |
| Clock | RTC synced over SNTP before capture; timing feeds the injection and bus-load checks |
| Transfer | gzip and upload through the existing Zeflash pipeline; export the `.log` for the tester |

## Running the test with a Zeflash capture

1. In Zipsure, **New test → EV car or e-bus (CAN)**, capture source **Import**, access point **Fitted Zeflash device**, and tick "captured in listen-only mode".
2. On the laptop with the paired agent: `zipsure-agent run --capture zeflash-export.log`.
3. The agent analyses the file locally and uploads only the summary; raw frames stay with you.

A fitted device sits deep in the vehicle, so check V2 (gateway isolation at the diagnostic port) is marked *not tested* for Zeflash captures. Repeat a short capture at the OBD-II or J1939 connector with the agent's CAN adapter to judge it.

To check a capture offline: `zipsure-agent can-analyze --file zeflash-export.log --bitrate 250000 --listen-only`.
