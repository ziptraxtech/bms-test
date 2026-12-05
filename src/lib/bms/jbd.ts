// JBD / Xiaoxiang "smart BMS" BLE protocol.
// Service 0xFF00, notify 0xFF01 (BMS → phone), write 0xFF02 (phone → BMS).
// Frame: DD <cmd/status> <len> <data…> <chk hi> <chk lo> 77
import type { Telemetry } from "./types.ts";

export const JBD_SERVICE = 0xff00;
export const JBD_NOTIFY = 0xff01;
export const JBD_WRITE = 0xff02;

/** Known OTA / DFU services. Exposure over the wireless link is checked in C7. */
export const DFU_SERVICES = [
  "0000fe59-0000-1000-8000-00805f9b34fb", // Nordic Secure DFU
  "00001530-1212-efde-1523-785feabcd123", // Nordic legacy DFU
  "f000ffc0-0451-4000-b000-000000000000", // TI OAD
  "0000ffc0-0000-1000-8000-00805f9b34fb", // generic vendor OTA (common on TI/CC254x clones)
];

function checksum(bytes: number[]): [number, number] {
  const sum = bytes.reduce((a, b) => a + b, 0);
  const c = (0x10000 - sum) & 0xffff;
  return [c >> 8, c & 0xff];
}

/** Build a frame. `rw` is 0xA5 (read) or 0x5A (write). */
export function frame(rw: 0xa5 | 0x5a, cmd: number, data: number[] = []): Uint8Array {
  const body = [cmd, data.length, ...data];
  return Uint8Array.from([0xdd, rw, ...body, ...checksum(body), 0x77]);
}

export const CMD = {
  basicInfo: frame(0xa5, 0x03),
  cellVoltages: frame(0xa5, 0x04),
  hardware: frame(0xa5, 0x05),
  /** Open factory/parameter mode. Only used as a probe and always closed with exitNoSave. */
  factoryEnter: frame(0x5a, 0x00, [0x56, 0x78]),
  factoryExitNoSave: frame(0x5a, 0x01, [0x00, 0x00]),
  /** MOSFET control: 0x00 0x00 = charge on, discharge on. Sent only when both are already on. */
  mosBothOn: frame(0x5a, 0xe1, [0x00, 0x00]),
};

export interface JbdResponse {
  cmd: number;
  status: number; // 0x00 = OK, 0x80 = error
  data: Uint8Array;
}

/** Collects notification chunks and emits complete frames. */
export class FrameAssembler {
  private buf: number[] = [];
  push(chunk: Uint8Array): JbdResponse | null {
    this.buf.push(...chunk);
    if (this.buf.length && this.buf[0] !== 0xdd) {
      const start = this.buf.indexOf(0xdd);
      this.buf = start < 0 ? [] : this.buf.slice(start);
    }
    if (this.buf.length < 4) return null;
    const len = this.buf[3];
    const total = len + 7;
    if (this.buf.length < total) return null;
    const f = this.buf.splice(0, total);
    if (f[total - 1] !== 0x77) return null;
    return { cmd: f[1], status: f[2], data: Uint8Array.from(f.slice(4, 4 + len)) };
  }
  reset() {
    this.buf = [];
  }
}

const u16 = (d: Uint8Array, i: number) => (d[i] << 8) | d[i + 1];
const s16 = (d: Uint8Array, i: number) => {
  const v = u16(d, i);
  return v > 32767 ? v - 65536 : v;
};

export function parseBasicInfo(d: Uint8Array): Omit<Telemetry, "cells" | "hardware"> {
  const ntc = d[22] ?? 0;
  const temps: number[] = [];
  for (let k = 0; k < ntc; k++) temps.push(Math.round(u16(d, 23 + 2 * k) - 2731) / 10);
  const date = u16(d, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    packVoltage: u16(d, 0) / 100,
    current: s16(d, 2) / 100,
    remainingAh: u16(d, 4) / 100,
    nominalAh: u16(d, 6) / 100,
    cycles: u16(d, 8),
    manufactureDate: `${(date >> 9) + 2000}-${pad((date >> 5) & 0x0f)}-${pad(date & 0x1f)}`,
    protectionBits: u16(d, 16),
    soc: d[19],
    fetState: d[20],
    temps,
  };
}

export function parseCellVoltages(d: Uint8Array): number[] {
  const cells: number[] = [];
  for (let k = 0; k + 1 < d.length; k += 2) cells.push(u16(d, k) / 1000);
  return cells;
}

export function parseHardware(d: Uint8Array): string {
  return Array.from(d)
    .map((c) => (c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : ""))
    .join("")
    .trim();
}

export const PROTECTION_FLAGS = [
  "Cell over-voltage",
  "Cell under-voltage",
  "Pack over-voltage",
  "Pack under-voltage",
  "Charge over-temperature",
  "Charge under-temperature",
  "Discharge over-temperature",
  "Discharge under-temperature",
  "Charge over-current",
  "Discharge over-current",
  "Short circuit",
  "Front-end IC error",
  "MOS software lock",
];

export const activeProtections = (bits: number) => PROTECTION_FLAGS.filter((_, k) => bits & (1 << k));
