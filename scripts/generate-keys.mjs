// Generates the Ed25519 key pair that signs BIN reports.
// Paste the output into .env. Keep the private key secret; publish the public key.
import { generateKeyPairSync } from "node:crypto";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const priv = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
const pub = publicKey.export({ format: "der", type: "spki" }).toString("base64");
console.log(`REPORT_SIGNING_PRIVATE_KEY="${priv}"`);
console.log(`REPORT_SIGNING_PUBLIC_KEY="${pub}"`);
