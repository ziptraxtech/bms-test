// Sample pricing (₹, excluding GST). Change here; every page and the checkout read from these lists.
// Everyone: one free wireless test per account, once, with a limited results report (try and see); pay once per report to unlock
//   the full report, its public QR record and the audit report.
// Businesses (B2B): annual plans or credit packs, for regulatory, insurance and Battery Aadhaar reporting.

export interface Plan {
  id: string;
  name: string;
  credits: number;
  pricePaise: number;
  audience: string;
  features: string[];
  highlight?: boolean;
}

export interface AnnualPlan extends Plan {
  segment: "b2b";
  /** Audit reports included for every report of the account while the plan is active. */
  audits: boolean;
  /** Portfolio audits across many assets. */
  portfolio: boolean;
}

/** Pay-as-you-go test credits, for businesses that test occasionally. Each live test uses one; simulator runs are free. */
export const PLANS: Plan[] = [
  { id: "starter", name: "Starter pack", credits: 10, pricePaise: 4_999_00, audience: "Owners, dealers and small workshops",
    features: ["10 live tests, any device type", "Full signed report + QR record per test", "Audit reports at ₹999 each"] },
  { id: "workshop", name: "Workshop pack", credits: 50, pricePaise: 19_999_00, audience: "Service centres and charging hubs",
    features: ["50 live tests, any device type", "Full signed report + QR record per test", "Audit reports at ₹999 each"] },
  { id: "fleet", name: "Fleet pack", credits: 250, pricePaise: 79_999_00, audience: "Fleets and pack makers",
    features: ["250 live tests, any device type", "Full signed report + QR record per test", "Audit reports at ₹999 each"] },
];

/** Free trial: every account gets this many live wireless tests, once (not renewed), with a limited results report.
 *  Every later test, monthly or ad hoc, is paid. */
export const FREE_TRIAL_TESTS = 1;

/** The free test covers wireless testing only, and its report shows only the wireless checks:
 *  the BMS over Bluetooth, and the commissioning Wi-Fi / Bluetooth exposure of chargers and BESS sites.
 *  Vehicle CAN, network probes, the other checks, the signed file, the QR record and audits are paid. */
export const FREE_CHECKS: Record<string, number[]> = { bms: [1, 2, 3, 7], ev_charger: [1], bess_ems: [1], iot_device: [1] };
export const isFreeProduct = (productType: string) => productType in FREE_CHECKS;

/** One report unlocked: for individuals this includes the full signed report, its QR record and the audit report;
 *  for businesses without an annual plan, the audit report. */
export const AUDIT_PRICE = { individual: 499_00, business: 999_00 } as const;
export const auditPrice = (accountType: string | null | undefined) => (accountType === "business" ? AUDIT_PRICE.business : AUDIT_PRICE.individual);

export const ANNUAL_PLANS: AnnualPlan[] = [
  { id: "business_annual", segment: "b2b", name: "CyberSafe Business", credits: 150, pricePaise: 99_999_00, audits: true, portfolio: true, highlight: true,
    audience: "Charging operators, fleets, installers and service networks",
    features: ["150 live tests a year", "Audit report with every test", "Portfolio audits across all your assets", "Unlimited field agents", "GST invoice"] },
  { id: "enterprise_annual", segment: "b2b", name: "CyberSafe Enterprise", credits: 600, pricePaise: 2_99_999_00, audits: true, portfolio: true,
    audience: "OEMs, utilities, large fleets and BESS developers",
    features: ["600 live tests a year", "Audit report with every test", "Portfolio audits across all your assets", "Unlimited field agents", "GST invoice"] },
];

export const planById = (id: string) => PLANS.find((p) => p.id === id);
export const annualById = (id: string) => ANNUAL_PLANS.find((p) => p.id === id);
export const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN");

export const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/** A renewal bought before expiry starts when the current plan ends, so no days are lost. */
export function renewalWindow(now: Date, currentEnd: Date | null): { startsAt: Date; endsAt: Date } {
  const startsAt = currentEnd && currentEnd > now ? currentEnd : now;
  return { startsAt, endsAt: new Date(startsAt.getTime() + YEAR_MS) };
}

export type ChargeDecision = { charge: boolean; tier: "free" | "full" } | { error: string };

/** Decides how a live test is paid for. Credits (from a plan or pack) come first and give the full report. Without
 *  credits, any account with a complete profile (email verified by
 *  Clerk, mobile number, EV brand and model) gets its one free wireless test (limited results report), counted per
 *  account and per mobile number. Simulator runs and admins
 *  are never charged. Everything else needs credits. */
export function chargeDecision(i: { role: string; productType: string; simulated: boolean; freeUsed: number; credits: number; profileComplete?: boolean }): ChargeDecision {
  if (i.simulated || i.role === "ADMIN") return { charge: false, tier: "full" };
  if (i.profileComplete === false) return { error: "Sign in with your email and add your mobile number and EV brand and model before testing." };
  if (i.credits >= 1) return { charge: true, tier: "full" };
  if (isFreeProduct(i.productType) && i.freeUsed < FREE_TRIAL_TESTS) return { charge: false, tier: "free" };
  if (!isFreeProduct(i.productType)) return { error: "This test type is paid (the free test covers wireless checks only). Buy credits or an annual plan under Plans & billing." };
  return { error: "You've used your free wireless test. Further tests are paid: buy credits, or unlock the full report of your free test. Simulators stay free." };
}
