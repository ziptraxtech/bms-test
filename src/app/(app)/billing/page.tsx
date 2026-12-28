import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { activePlan, coverEnds, liveTestAllowance } from "@/lib/entitlements";
import { ANNUAL_PLANS, PLANS, annualById, auditPrice, planById, rupees, type Plan } from "@/lib/plans";
import { razorpayEnabled } from "@/lib/razorpay";
import { CheckoutButton } from "@/components/CheckoutButton";
import { Card, Empty, Notice, PageHeader, Stat, cx, fmtDate } from "@/components/ui";

export const metadata = { title: "Plans & billing" };
const REASON = { PURCHASE: "Purchase", TEST: "Live test", ADMIN_GRANT: "Added by Zipsure", REFUND: "Refund" } as const;

function PlanCard({ p, cta, unit, purchase }: { p: Plan; cta: string; unit: string; purchase: { kind: "credits" | "annual"; planId: string } }) {
  return (
    <div className={cx("flex flex-col rounded-xl border bg-white p-6", p.highlight ? "border-cobalt-600 ring-2 ring-cobalt-600" : "border-line")}>
      {p.highlight && <span className="mb-2 self-start rounded-full bg-cobalt-50 px-2.5 py-0.5 text-xs font-semibold text-cobalt-600">Most chosen</span>}
      <h3 className="text-xl font-semibold">{p.name}</h3>
      <p className="text-sm text-muted">{p.audience}</p>
      <p className="mt-4 font-display text-4xl font-bold">{rupees(p.pricePaise)}<span className="text-base font-medium text-muted">{unit}</span></p>
      <p className="text-sm text-muted">{p.credits} tests · {rupees(Math.round(p.pricePaise / p.credits))} per test</p>
      <ul className="my-5 flex-1 space-y-1.5 text-[15px]">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
      {razorpayEnabled() ? <CheckoutButton purchase={purchase} label={cta} primary={p.highlight} />
        : <p className="text-center text-sm">Invoice: <span className="font-semibold text-cobalt-600">sales@zipsureai.com</span></p>}
    </div>
  );
}

export default async function Billing() {
  const user = await requireUser();
  const [ledger, orders, plan, ends, me] = await Promise.all([
    prisma.creditEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.order.findMany({ where: { userId: user.id, status: "PAID" }, orderBy: { createdAt: "desc" }, take: 20 }),
    activePlan(user.id), coverEnds(user.id),
    prisma.user.findUnique({ where: { id: user.id }, select: { accountType: true } }),
  ]);
  const business = me?.accountType === "business";
  const allowance = await liveTestAllowance({ ...user, accountType: me?.accountType ?? "individual" });
  const price = rupees(auditPrice(me?.accountType));
  const orderName = (id: string | null) => {
    const o = orders.find((x) => x.id === id);
    if (!o) return "";
    return o.kind === "audit" ? `Audit report ${o.reportId}` : (annualById(o.planId) ?? planById(o.planId))?.name ?? "";
  };

  return (
    <>
      <PageHeader title="Plans & billing" subtitle={business ? "Annual plans, test credits and audit reports for your business. Simulator runs are always free. Prices exclude GST."
        : "Try one wireless test free; every further test and report is paid. Simulator runs are always free. Prices exclude GST."} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Current plan" value={user.role === "ADMIN" ? "Admin" : plan?.plan.name ?? (business ? "Pay as you go" : "Free")}
          note={plan ? `Covered until ${fmtDate(ends ?? plan.sub.endsAt).split(",")[0]}${plan.plan.portfolio ? " · portfolio audits" : ""}` : `Unlock any report for ${price}`} />
        {user.role === "ADMIN" || user.credits > 0
          ? <Stat label="Test credits left" value={user.role === "ADMIN" ? "∞" : user.credits} note="One per live test, any device type" />
          : <Stat label="Free wireless test" value={allowance.freeLeft ? "Available" : "Used"} note="One per account, not renewed" />}
        <Stat label="Purchases" value={orders.length} note={orders[0] ? `Last on ${fmtDate(orders[0].paidAt ?? orders[0].createdAt)}` : "None yet"} />
      </div>
      {!razorpayEnabled() && <div className="mt-6"><Notice tone="warn">Online payment is not configured on this server. Ask Zipsure for an invoice; an admin will start the plan or add credits.</Notice></div>}

      {(
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-line bg-white p-6">
            <h2 className="text-xl font-semibold">Free wireless test</h2>
            <p className="mt-1 font-display text-4xl font-bold">₹0</p>
            <ul className="mt-4 space-y-1.5 text-[15px]">
              <li>✓ One live test per account, once, wireless only: a battery BMS over Bluetooth, or a charger or BESS site&apos;s Wi-Fi and Bluetooth exposure</li>
              <li>✓ Results report: overall verdict, plus findings for the wireless checks</li>
              <li>✓ Unlimited simulator runs to see every test</li>
            </ul>
            <p className="mt-4 text-sm text-muted">Every account gets it once. No card needed. Later tests, monthly or ad hoc, use credits or a plan. Vehicle CAN tests, network checks, signed files, QR records and audits are paid.</p>
          </div>
          <div className="rounded-xl border border-cobalt-600 bg-white p-6 ring-2 ring-cobalt-600">
            <h2 className="text-xl font-semibold">Unlock a full report</h2>
            <p className="mt-1 font-display text-4xl font-bold">{price}<span className="text-base font-medium text-muted"> per report</span></p>
            <ul className="mt-4 space-y-1.5 text-[15px]">
              <li>✓ Results and measured data for every check</li>
              <li>✓ Signed report file and a public QR record for a buyer, insurer or service centre</li>
              <li>✓ Standards-mapped audit report with fixes, as PDF</li>
            </ul>
            <p className="mt-4 text-sm text-muted">Unlock from the report page of a free test. One-time payment. For more tests, buy credits{business ? " or an annual plan" : ""} below.</p>
          </div>
        </div>
      )}

      {!business && <h2 className="mt-12 text-xl font-semibold text-muted">For businesses</h2>}
      {!business && <p className="mt-1 text-muted">Running tests for clients, a fleet or regulatory reporting? Business accounts get annual plans with audits and portfolio reports. Contact sales@zipsureai.com to switch your account.</p>}
      <h2 id="annual" className="mt-10 text-2xl font-bold">Annual plans</h2>
      <p className="mt-1 text-muted">Tests for the year, an audit report with every test and portfolio audits across all your assets, for regulatory, insurance and Battery Aadhaar reporting. Renewing early adds a year from the current end date.</p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        {ANNUAL_PLANS.map((p) => (
          <PlanCard key={p.id} p={p} unit="/year" cta={plan?.plan.id === p.id ? "Renew for another year" : `Start ${p.name}`} purchase={{ kind: "annual", planId: p.id }} />
        ))}
      </div>

      <h2 className="mt-10 text-2xl font-bold">Credit packs</h2>
      <p className="mt-1 text-muted">Test credits that don&apos;t expire, for occasional testing. Audit reports for single tests are {rupees(auditPrice("business"))} each from the report page.</p>
      <div className="mt-5 grid gap-6 md:grid-cols-3">
        {PLANS.map((p) => <PlanCard key={p.id} p={p} unit="" cta={`Buy ${p.credits} credits`} purchase={{ kind: "credits", planId: p.id }} />)}
      </div>

      <Card className="mt-10" title="History">
        {ledger.length === 0 && orders.length === 0 ? <Empty title="No billing activity yet" /> : (
          <ul className="-my-2 divide-y divide-line">
            {orders.filter((o) => o.kind === "audit").map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-4 py-3 text-[15px]">
                <span><span className="block font-medium">Report unlock</span><span className="block text-sm text-muted">{fmtDate(o.paidAt ?? o.createdAt)} · {o.reportId}</span></span>
                <span className="font-display font-bold">{rupees(o.amountPaise)}</span>
              </li>
            ))}
            {ledger.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-4 py-3 text-[15px]">
                <span><span className="block font-medium">{REASON[l.reason]}</span>
                  <span className="block text-sm text-muted">{fmtDate(l.createdAt)}{l.reason === "TEST" && l.ref ? ` · ${l.ref}` : ""}{l.reason === "PURCHASE" ? ` · ${orderName(l.ref)}` : ""}</span></span>
                <span className={cx("font-display text-lg font-bold tabular-nums", l.delta > 0 ? "text-pass" : "text-ink")}>{l.delta > 0 ? `+${l.delta}` : l.delta}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-4 text-sm text-muted">Payments are processed by Razorpay. Refunds are reviewed case by case; see the <Link href="/refunds" className="text-cobalt-600 hover:underline">refund policy</Link> and <Link href="/terms" className="text-cobalt-600 hover:underline">terms</Link>.</p>
    </>
  );
}
