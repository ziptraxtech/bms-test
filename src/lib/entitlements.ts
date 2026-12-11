import "server-only";
import { prisma } from "./db";
import { FREE_TRIAL_TESTS, annualById, auditPrice, chargeDecision, rupees } from "./plans";
import { profileComplete } from "./profile";

/** The annual plan in force now, if any. */
export async function activePlan(userId: string) {
  const now = new Date();
  const sub = await prisma.subscription.findFirst({
    where: { userId, status: "ACTIVE", startsAt: { lte: now }, endsAt: { gt: now } }, orderBy: { endsAt: "desc" },
  });
  const plan = sub ? annualById(sub.planId) : undefined;
  return sub && plan ? { sub, plan } : null;
}

/** Last day of cover, counting renewals bought in advance. */
export async function coverEnds(userId: string) {
  const last = await prisma.subscription.findFirst({ where: { userId, status: "ACTIVE", endsAt: { gt: new Date() } }, orderBy: { endsAt: "desc" } });
  return last?.endsAt ?? null;
}

export async function canViewAudit(user: { id: string; role: string }, reportId: string) {
  if (user.role === "ADMIN") return { ok: true, via: "admin" as const };
  const [p, report] = await Promise.all([activePlan(user.id), prisma.report.findUnique({ where: { id: reportId }, select: { tier: true } })]);
  // A plan covers audits of paid tests; a free wireless test is opened only by unlocking that report.
  if (p?.plan.audits && report?.tier !== "free") return { ok: true, via: "plan" as const };
  const unlock = await prisma.auditUnlock.findUnique({ where: { userId_reportId: { userId: user.id, reportId } } });
  return unlock ? { ok: true, via: "purchase" as const } : { ok: false, via: null };
}

export async function canPortfolio(user: { id: string; role: string }) {
  if (user.role === "ADMIN") return true;
  return !!(await activePlan(user.id))?.plan.portfolio;
}

/** How the next live test of a product would be paid for, for the test pages and the job API. */
export async function liveTestAllowance(user: { id: string; role: string; accountType: string; credits: number }, productType = "bms") {
  const me = await prisma.user.findUnique({ where: { id: user.id }, select: { phone: true, evBrand: true, evModel: true, onboardedAt: true } });
  const freeUsed = await prisma.report.count({ where: { tier: "free", simulated: false, OR: [{ userId: user.id }, ...(me?.phone ? [{ trialPhone: me.phone }] : [])] } });
  const d = chargeDecision({ role: user.role, productType, simulated: false, freeUsed, credits: user.credits, profileComplete: profileComplete(me) });
  const freeLeft = Math.max(0, FREE_TRIAL_TESTS - freeUsed);
  const note = user.role === "ADMIN" ? "Admin: no charge."
    : "error" in d ? d.error
    : d.tier === "free" ? `Your one-time free wireless test: results for the wireless checks only. Unlock the full report and audit for ${rupees(auditPrice(user.accountType))}.`
    : `Uses 1 credit when the report is issued · ${user.credits} left.`;
  return { canRun: !("error" in d), freeLeft, note };
}

/** Whether the full report (details, QR record, signed file) is open: paid tests, unlocked free tests, admins. */
export async function reportIsFull(report: { id: string; tier: string; userId: string }, viewer?: { id: string; role: string }) {
  if (report.tier !== "free" || viewer?.role === "ADMIN") return true;
  return !!(await prisma.auditUnlock.findUnique({ where: { userId_reportId: { userId: report.userId, reportId: report.id } } }));
}
