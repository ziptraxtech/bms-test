import { randomBytes } from "node:crypto";

// Browser approval for new agents (the "device code" pattern used by TV apps and CLIs): the laptop asks for a
// short code, opens /connect/<code>, and the person who is signed in clicks Connect. Nothing to copy or type.

export const CONNECT_TTL_MS = 10 * 60 * 1000;
export const CONNECT_POLL_SECONDS = 3;
export const newConnectSecret = () => "zsc_" + randomBytes(32).toString("base64url");
/** 8 characters with no look-alikes (no 0/O, 1/I), so the laptop and page are easy to compare. */
export function newConnectCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 symbols, so b % 32 is unbiased
  return Array.from(randomBytes(8), (b) => A[b % A.length]).join("");
}
/** ABCD2345 -> ABCD-2345, as shown on both the laptop and the page so the person can match them. */
export const showCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
/** Accepts the code as typed or from the link: any case, with or without the dash. */
export const normaliseCode = (c: string) => c.replace(/[\s-]/g, "").toUpperCase();
export const validCode = (c: string) => /^[A-Z2-9]{8}$/.test(c);
