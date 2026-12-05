// Server-only Ed25519 signing of ZSR2 reports.
import { createPrivateKey, createPublicKey, sign, verify, type KeyObject } from "node:crypto";

let priv: KeyObject | null = null;
let pub: KeyObject | null = null;

function keys() {
  if (!priv || !pub) {
    const p = process.env.REPORT_SIGNING_PRIVATE_KEY;
    const q = process.env.REPORT_SIGNING_PUBLIC_KEY;
    if (!p || !q) throw new Error("REPORT_SIGNING_PRIVATE_KEY / REPORT_SIGNING_PUBLIC_KEY are not set. Run `npm run keys:generate`.");
    priv = createPrivateKey({ key: Buffer.from(p, "base64"), format: "der", type: "pkcs8" });
    pub = createPublicKey({ key: Buffer.from(q, "base64"), format: "der", type: "spki" });
  }
  return { priv, pub };
}

export const keyId = () => process.env.REPORT_KEY_ID || "zs-default";

export function signBytes(data: Uint8Array): Uint8Array {
  return new Uint8Array(sign(null, data, keys().priv));
}

export function verifyBytes(data: Uint8Array, signature: Uint8Array): boolean {
  try {
    return verify(null, data, keys().pub, signature);
  } catch {
    return false;
  }
}

export function publicKeyPem(): string {
  return keys().pub.export({ format: "pem", type: "spki" }).toString();
}
