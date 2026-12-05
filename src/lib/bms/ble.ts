// Browser-side Web Bluetooth session. Reads with the vendor's documented read
// commands; the two write probes are non-destructive (see suite.ts C4 and C5).
// Runs only in Chrome/Edge on Android, Windows, macOS, ChromeOS and Linux, over HTTPS.
import { CMD, DFU_SERVICES, FrameAssembler, JBD_NOTIFY, JBD_SERVICE, JBD_WRITE, parseBasicInfo, parseCellVoltages, parseHardware, type JbdResponse } from "./jbd.ts";
import type { Disclosure, Observations, Telemetry } from "./types.ts";

export interface SessionHooks {
  log: (line: string) => void;
  step: (testId: number) => void;
  /** Ask the tester whether the phone showed a PIN/passkey prompt. */
  askPairingPrompt: () => Promise<boolean>;
}

export const bluetoothSupported = () => typeof navigator !== "undefined" && !!navigator.bluetooth;

export async function runBleSession(
  hooks: SessionHooks,
  base: { defaultConfig: boolean; disclosure: Disclosure },
): Promise<Observations> {
  if (!bluetoothSupported()) {
    throw new Error("Web Bluetooth is not available in this browser. Use Chrome or Edge on Android, Windows, macOS or ChromeOS.");
  }
  const { log, step } = hooks;

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [JBD_SERVICE, 0x180a, ...DFU_SERVICES],
  });
  step(1);
  log(`Selected "${device.name || "unnamed"}"`);

  const gatt = await device.gatt!.connect();
  step(2);
  log("GATT connection opened");

  const services = await gatt.getPrimaryServices().catch(() => [] as BluetoothRemoteGATTService[]);
  const uuids = services.map((s) => s.uuid);
  log(`Services: ${uuids.join(", ") || "none visible"}`);

  const jbd = services.find((s) => s.uuid.startsWith("0000ff00"));
  const asm = new FrameAssembler();
  let pending: ((r: JbdResponse | null) => void) | null = null;
  let tx: BluetoothRemoteGATTCharacteristic | null = null;
  let channelError: string | undefined;

  if (jbd) {
    try {
      const rx = await jbd.getCharacteristic(JBD_NOTIFY);
      tx = await jbd.getCharacteristic(JBD_WRITE);
      await rx.startNotifications();
      rx.addEventListener("characteristicvaluechanged", (e) => {
        const v = (e.target as BluetoothRemoteGATTCharacteristic).value!;
        const f = asm.push(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
        if (f && pending) pending(f);
      });
    } catch (e) {
      channelError = (e as Error).message;
      tx = null;
    }
  }

  const send = async (bytes: Uint8Array, timeoutMs = 1600): Promise<JbdResponse | null> => {
    if (!tx) return null;
    asm.reset();
    const p = new Promise<JbdResponse | null>((res) => {
      pending = res;
      setTimeout(() => res(null), timeoutMs);
    });
    try {
      await tx.writeValue(bytes as BufferSource);
    } catch {
      pending = null;
      return null;
    }
    const r = await p;
    pending = null;
    return r;
  };

  // C3 — data read
  step(3);
  let telemetry: Telemetry | null = null;
  const basic = await send(CMD.basicInfo);
  if (basic && basic.status === 0) {
    const cells = await send(CMD.cellVoltages);
    const hw = await send(CMD.hardware);
    telemetry = {
      ...parseBasicInfo(basic.data),
      cells: cells && cells.status === 0 ? parseCellVoltages(cells.data) : [],
      hardware: hw && hw.status === 0 ? parseHardware(hw.data) : undefined,
    };
    log(`Read ${telemetry.packVoltage} V, SoC ${telemetry.soc}%, ${telemetry.cells.length} cells`);
  } else log("No battery data returned");

  const prompted = await hooks.askPairingPrompt();

  // C4 — configuration access probe (open, then close without saving)
  step(4);
  let configModeAccepted: boolean | null = null;
  if (tx) {
    const r = await send(CMD.factoryEnter);
    configModeAccepted = !!r && r.status === 0;
    if (configModeAccepted) {
      await send(CMD.factoryExitNoSave);
      log("Factory mode closed without saving");
    }
  }

  // C5 — MOSFET command probe, only when it cannot change state
  step(5);
  let mosCommandAccepted: boolean | null = null;
  let mosSkippedReason: string | undefined;
  if (!tx) mosSkippedReason = "No command channel found.";
  else if (telemetry?.fetState !== 3) mosSkippedReason = "Skipped: a MOSFET is off or its state is unknown, so the probe could change state.";
  else {
    const r = await send(CMD.mosBothOn);
    mosCommandAccepted = !!r && r.status === 0;
  }

  step(7);
  const dfuServiceExposed = uuids.some((u) => DFU_SERVICES.includes(u));

  try { gatt.disconnect(); } catch { /* already gone */ }
  log("Disconnected");

  return {
    ...base,
    deviceName: device.name || "",
    simulated: false,
    services: uuids,
    connectedWithoutPairing: !prompted,
    dataReadWithoutAuth: !!telemetry,
    dataChannelError: channelError,
    configModeAccepted,
    mosCommandAccepted,
    mosSkippedReason,
    dfuServiceExposed,
    telemetry,
  };
}
