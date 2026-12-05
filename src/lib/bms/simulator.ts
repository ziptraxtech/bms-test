// Sample packs for training and demos. Reports made from them are flagged SIMULATED.
import type { Observations, Telemetry } from "./types.ts";

export interface SimProfile {
  id: string;
  label: string;
  summary: string;
  deviceName: string;
  needsPairing: boolean;
  dataOpen: boolean;
  configOpen: boolean;
  mosOpen: boolean;
  dfu: boolean;
  model: string;
  cellCount: number;
  base: number;
  offsets: Record<number, number>;
  soc: number;
  cycles: number;
  temps: number[];
  current: number;
  nominalAh: number;
}

export const SIM_PROFILES: SimProfile[] = [
  { id: "open", label: "E-rickshaw pack, open BLE", summary: "JBD-style BMS, no pairing, OTA exposed", deviceName: "xiaoxiang BMS",
    needsPairing: false, dataOpen: true, configOpen: true, mosOpen: true, dfu: true, model: "JBD-SP16S020",
    cellCount: 16, base: 3.296, offsets: { 11: -0.071, 4: -0.032 }, soc: 52, cycles: 418, temps: [31.2, 34.6], current: -0.42, nominalAh: 100 },
  { id: "partial", label: "2W pack, bonded but settings open", summary: "Pairing required, factory mode still accepted", deviceName: "BMS-2W-4471",
    needsPairing: true, dataOpen: false, configOpen: true, mosOpen: false, dfu: false, model: "Daly-S20-BLE",
    cellCount: 20, base: 3.611, offsets: { 7: -0.018 }, soc: 47, cycles: 126, temps: [29.4, 30.1], current: 0, nominalAh: 30 },
  { id: "hardened", label: "2W pack, hardened", summary: "LE Secure Connections, no open commands", deviceName: "ZB2W-8812",
    needsPairing: true, dataOpen: false, configOpen: false, mosOpen: false, dfu: false, model: "ZB-SmartBMS-v3",
    cellCount: 20, base: 3.642, offsets: {}, soc: 55, cycles: 38, temps: [27.8, 28.2], current: 0, nominalAh: 40 },
];

export function simTelemetry(p: SimProfile): Telemetry {
  const cells = Array.from({ length: p.cellCount }, (_, k) => +(p.base + (p.offsets[k] ?? 0) + (((k * 37) % 7) - 3) * 0.0009).toFixed(3));
  return {
    packVoltage: +cells.reduce((a, b) => a + b, 0).toFixed(2),
    current: p.current, soc: p.soc, cycles: p.cycles, nominalAh: p.nominalAh,
    manufactureDate: "2025-06-14", protectionBits: 0, fetState: 3, cells, temps: p.temps, hardware: p.model,
  };
}

export function simObservations(p: SimProfile, base: Pick<Observations, "defaultConfig" | "disclosure">): Observations {
  return {
    ...base,
    deviceName: p.deviceName,
    simulated: true,
    simulatorProfile: p.id,
    services: ["0000ff00-0000-1000-8000-00805f9b34fb", ...(p.dfu ? ["0000fe59-0000-1000-8000-00805f9b34fb"] : [])],
    connectedWithoutPairing: !p.needsPairing,
    dataReadWithoutAuth: p.dataOpen,
    configModeAccepted: p.configOpen,
    mosCommandAccepted: p.mosOpen,
    dfuServiceExposed: p.dfu,
    // Health data comes from the owner's authorised session in the real flow; included here for the demo.
    telemetry: simTelemetry(p),
  };
}
