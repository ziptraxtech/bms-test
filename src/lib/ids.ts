const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

/** Report IDs look like ZS7K2QM9XHPA: short enough for a QR and for reading aloud. */
export function newReportId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return "ZS" + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export const REPORT_ID_RE = /^ZS[A-Z2-9]{10}$/;

/** Battery Pack Aadhaar Number: 21 alphanumeric characters (MoRTH draft guideline). */
export const BPAN_RE = /^[A-Z0-9]{21}$/;
export const normaliseBpan = (s: string) => s.replace(/[\s-]/g, "").toUpperCase();

/** Find a BPAN inside whatever a pack's QR code holds. */
export function bpanFromQr(text: string): string | null {
  const m = text.toUpperCase().match(/[A-Z0-9]{21}/);
  return m ? m[0] : null;
}

export function reportUrl(id: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "").replace(/\/$/, "");
  return `${base}/r/${id}`;
}
