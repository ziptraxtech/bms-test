// Account profile rules shared by onboarding, the free-test check and the webhook. No imports, so unit tests run
// without the database or Clerk.

/** Common EV brands in India, for the onboarding picker. "Other" lets people type their own. */
export const EV_BRANDS = {
  "Two-wheeler": ["Ather", "Ola Electric", "TVS", "Bajaj Chetak", "Hero Vida", "Ampere", "Okinawa", "Revolt", "Simple Energy", "River", "Pure EV", "Kinetic Green", "Ultraviolette", "Bounce"],
  "Three-wheeler": ["Mahindra Last Mile Mobility", "Piaggio", "Euler", "Altigreen", "Bajaj", "Kinetic Green", "Lohia", "YC Electric", "Saera"],
  "Car": ["Tata Motors", "Mahindra", "MG", "Hyundai", "Kia", "BYD", "Citroën", "BMW", "Mercedes-Benz", "Volvo", "Maruti Suzuki", "Tesla"],
  "Bus / truck": ["Olectra", "JBM", "Switch Mobility", "PMI Electro", "Tata Motors", "Eicher", "EKA Mobility"],
} as const;

/** Indian mobile numbers to E.164 (+91XXXXXXXXXX). Also accepts other E.164 numbers as typed. Null if invalid. */
export function normalizePhone(raw: string): string | null {
  const s = raw.replace(/[\s\-().]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(s) && !s.startsWith("+91")) return s;
  const m = s.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  return m ? `+91${m[1]}` : null;
}

export interface ProfileFields { phone: string | null; evBrand: string | null; evModel: string | null; onboardedAt: Date | null }

/** A test (free or paid) needs a signed-in email account with mobile number, EV brand and model on file. */
export function profileComplete(u: ProfileFields | null | undefined): boolean {
  return !!(u && u.onboardedAt && u.phone && u.evBrand?.trim() && u.evModel?.trim());
}

/** Admins are the emails in ADMIN_EMAILS (comma-separated), so no password ever needs seeding. */
export function isAdminEmail(email: string, list: string = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.ADMIN_EMAILS ?? ""): boolean {
  return list.split(",").map((e: string) => e.trim().toLowerCase()).filter(Boolean).includes(email.trim().toLowerCase());
}
