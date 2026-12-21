// ZSR — the Zipsure binary fitness report. Little-endian.
// Version 3 (current) adds a product type and a free-form asset ID; version 2 files still decode.
//
//   0   magic "ZSR2" (kept for every version; the version byte tells them apart)
//   4   u8  format version (3; 2 for battery-only files issued before product types)
//   5   u8  verdict (0 FIT, 1 CONDITIONAL, 2 UNFIT)
//   6   u8  grade (ASCII A–D)
//   7   u8  category (ASCII L/M/N, S for stationary storage, - when not a pack)
//   8   21  BPAN (ASCII, space padded; spaces when the asset is not a battery pack)
//   29  12  report ID (ASCII, space padded)
//   41  u32 issued, Unix seconds
//   45  u16 pack voltage ×100
//   47  i16 current ×100
//   49  u8  SoC (255 = unknown)
//   50  u16 cycle count
//   52  u8  cell count      53 u8 sensor count
//   54  u8  test count      55 u8 uniformity score (255 = n/a)
//   56  u8  flags (bit0 simulated)
//   57  u8  product type (0 battery BMS, 1 EV charger on site, 2 BESS / EMS site, 3 vehicle CAN, 4 Wi-Fi / IoT device,
//           5 grid-scale plant (listen-only), 6 charger two-channel cross-check)   [v3]
//   58  6   reserved
//   64  cells (u16 mV each), temperatures (i16 °C×10 each), tests (u8 id, u8 outcome)
//   …   strings, each u8 length + UTF-8: OEM, model, tester, signing key ID, asset ID [v3]
//   end-96  SHA-256 of all bytes before it
//   end-64  Ed25519 signature over all bytes before it (payload + hash)
import type { Grade, TestOutcome, VerdictName } from "../bms/types.ts";

export const MAGIC = "ZSR2";
const VERDICTS: VerdictName[] = ["FIT", "CONDITIONAL", "UNFIT"];
const OUTCOMES: TestOutcome[] = ["pass", "warn", "fail", "na"];
export const PRODUCT_CODES = ["bms", "ev_charger", "bess_ems", "vehicle_can", "iot_device", "grid_plant", "charger_crosscheck"] as const;
export type ProductCode = (typeof PRODUCT_CODES)[number];
const enc = new TextEncoder();
const dec = new TextDecoder();

export interface BinReport {
  id: string;
  productType: ProductCode;
  assetId: string; // BPAN for battery packs, serial number or site asset ID otherwise
  bpan: string; // "" when the asset is not a battery pack
  category: "L" | "M" | "N" | "S" | "-";
  verdict: VerdictName;
  grade: Grade;
  issuedAt: number; // ms
  packVoltage: number;
  current: number;
  soc: number | null;
  cycles: number;
  cells: number[];
  temps: number[];
  tests: { id: number; outcome: TestOutcome }[];
  uniformity: number | null;
  simulated: boolean;
  oem: string;
  bmsModel: string;
  tester: string;
  keyId: string;
}

const str = (s: string) => enc.encode(s).slice(0, 255);

/** Payload only (no hash, no signature). */
export function encodePayload(r: BinReport): Uint8Array {
  const cells = r.cells.slice(0, 255), temps = r.temps.slice(0, 255), tests = r.tests.slice(0, 255);
  const strings = [r.oem, r.bmsModel, r.tester, r.keyId, r.assetId].map((s) => str(s || ""));
  const len = 64 + cells.length * 2 + temps.length * 2 + tests.length * 2 + strings.reduce((a, s) => a + 1 + s.length, 0);
  const b = new Uint8Array(len);
  const v = new DataView(b.buffer);
  b.set(enc.encode(MAGIC), 0);
  b[4] = 3;
  b[5] = VERDICTS.indexOf(r.verdict);
  b[6] = r.grade.charCodeAt(0);
  b[7] = r.category.charCodeAt(0);
  b.set(enc.encode(r.bpan.padEnd(21, " ").slice(0, 21)), 8);
  b.set(enc.encode(r.id.padEnd(12, " ").slice(0, 12)), 29);
  v.setUint32(41, Math.floor(r.issuedAt / 1000), true);
  v.setUint16(45, Math.max(0, Math.min(65535, Math.round(r.packVoltage * 100))), true);
  v.setInt16(47, Math.max(-32768, Math.min(32767, Math.round(r.current * 100))), true);
  b[49] = r.soc ?? 255;
  v.setUint16(50, Math.min(65535, r.cycles), true);
  b[52] = cells.length;
  b[53] = temps.length;
  b[54] = tests.length;
  b[55] = r.uniformity ?? 255;
  b[56] = r.simulated ? 1 : 0;
  b[57] = Math.max(0, PRODUCT_CODES.indexOf(r.productType));
  let o = 64;
  for (const c of cells) { v.setUint16(o, Math.round(c * 1000), true); o += 2; }
  for (const t of temps) { v.setInt16(o, Math.round(t * 10), true); o += 2; }
  for (const t of tests) { b[o++] = t.id; b[o++] = OUTCOMES.indexOf(t.outcome); }
  for (const s of strings) { b[o++] = s.length; b.set(s, o); o += s.length; }
  return b;
}

export async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", data as BufferSource));
}

export function assemble(payload: Uint8Array, hash: Uint8Array, signature: Uint8Array): Uint8Array {
  const out = new Uint8Array(payload.length + 96);
  out.set(payload, 0);
  out.set(hash, payload.length);
  out.set(signature, payload.length + 32);
  return out;
}

export interface DecodedBin extends BinReport {
  version: number;
  payload: Uint8Array;
  signed: Uint8Array; // payload + hash: what the signature covers
  hash: Uint8Array;
  signature: Uint8Array;
  hashOk: boolean;
}

export async function decodeBin(bytes: Uint8Array): Promise<DecodedBin> {
  if (bytes.length < 64 + 96 || dec.decode(bytes.slice(0, 4)) !== MAGIC) throw new Error("This is not a Zipsure report file.");
  const payload = bytes.slice(0, bytes.length - 96);
  const hash = bytes.slice(bytes.length - 96, bytes.length - 64);
  const signature = bytes.slice(bytes.length - 64);
  const calc = await sha256(payload);
  const v = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const b = payload;
  const version = b[4];
  if (version !== 2 && version !== 3) throw new Error(`Unsupported report format version ${version}.`);
  const r: Partial<BinReport> = {
    verdict: VERDICTS[b[5]] ?? "UNFIT",
    grade: String.fromCharCode(b[6]) as Grade,
    category: String.fromCharCode(b[7]) as BinReport["category"],
    bpan: dec.decode(b.slice(8, 29)).trim(),
    id: dec.decode(b.slice(29, 41)).trim(),
    issuedAt: v.getUint32(41, true) * 1000,
    packVoltage: v.getUint16(45, true) / 100,
    current: v.getInt16(47, true) / 100,
    soc: b[49] === 255 ? null : b[49],
    cycles: v.getUint16(50, true),
    uniformity: b[55] === 255 ? null : b[55],
    simulated: (b[56] & 1) === 1,
    cells: [], temps: [], tests: [],
  };
  let o = 64;
  for (let k = 0; k < b[52]; k++) { r.cells!.push(v.getUint16(o, true) / 1000); o += 2; }
  for (let k = 0; k < b[53]; k++) { r.temps!.push(v.getInt16(o, true) / 10); o += 2; }
  for (let k = 0; k < b[54]; k++) { r.tests!.push({ id: b[o], outcome: OUTCOMES[b[o + 1]] ?? "na" }); o += 2; }
  const s: string[] = [];
  for (let k = 0; k < (version === 3 ? 5 : 4); k++) { const n = b[o++]; s.push(dec.decode(b.slice(o, o + n))); o += n; }
  [r.oem, r.bmsModel, r.tester, r.keyId] = s;
  r.productType = version === 3 ? PRODUCT_CODES[b[57]] ?? "bms" : "bms";
  r.assetId = version === 3 ? s[4] : r.bpan;
  return {
    ...(r as BinReport),
    version,
    payload, hash, signature,
    signed: bytes.slice(0, bytes.length - 64),
    hashOk: calc.length === hash.length && calc.every((x, i) => x === hash[i]),
  };
}

export const toHex = (u: Uint8Array) => Array.from(u, (x) => x.toString(16).padStart(2, "0")).join("");
