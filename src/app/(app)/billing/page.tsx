import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PLANS, planById, rupees } from "@/lib/plans";
import { razorpayEnabled } from "@/lib/razorpay";
import { CheckoutButton } from "@/components/CheckoutButton";
import { Card, Empty, Notice, PageHeader, Stat, cx, fmtDate } from "@/components/ui";

export const metadata = { title: "Plans & credits" };
const REASON = { PURCHASE: "Plan purchase", TEST: "Live test", ADMIN_GRANT: "Added by Zipsure", REFUND: "Refund" } as const;

export default async function Billing() {
  const user = await requireUser();
  const [ledger, orders] = await Promise.all([
    prisma.creditEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.order.findMany({ where: { userId: user.id, status: "PAID" }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  const used = ledger.filter((l) => l.reason === "TEST").length;

  return (
    <>
      <PageHeader title="Plans & credits" subtitle="One credit per live BMS test. Simulator runs are always free. Prices exclude GST." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Credits left" value={user.role === "ADMIN" ? "∞" : user.credits} />
        <Stat label="Live tests (recent)" value={used} note="From the last 30 credit entries" />
        <Stat label="Purchases" value={orders.length} note={orders[0] ? `Last on ${fmtDate(orders[0].paidAt ?? orders[0].createdAt)}` : "None yet"} />
      </div>

      {!razorpayEnabled() && <div className="mt-6"><Notice tone="warn">Online payment is not configured on this server. Ask Zipsure for an invoice; an admin will add the credits.</Notice></div>}

      <div className="mt-6 grid gap-6 md:grid-cols-3">
        {PLANS.map((p) => (
          <div key={p.id} className={cx("flex flex-col rounded-xl border bg-white p-6", p.highlight ? "border-cobalt-600 ring-2 ring-cobalt-600" : "border-line")}>
            {p.highlight && <span className="mb-2 self-start rounded-full bg-cobalt-50 px-2.5 py-0.5 text-xs font-semibold text-cobalt-600">Most chosen</span>}
            <h2 className="text-xl font-semibold">{p.name}</h2>
            <p className="text-sm text-muted">{p.audience}</p>
            <p className="mt-4 font-display text-4xl font-bold">{rupees(p.pricePaise)}</p>
            <p className="text-sm text-muted">{p.credits} tests · {rupees(Math.round(p.pricePaise / p.credits))} each</p>
            <ul className="my-5 flex-1 space-y-1.5 text-[15px]">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
            {razorpayEnabled() ? <CheckoutButton planId={p.id} label={`Buy ${p.credits} credits`} primary={p.highlight} />
              : <a href="mailto:sales@zipsureai.com" className="text-center text-sm font-semibold text-cobalt-600">sales@zipsureai.com</a>}
          </div>
        ))}
      </div>

      <Card className="mt-6" title="Credit history">
        {ledger.length === 0 ? <Empty title="No credit activity yet" /> : (
          <ul className="-my-2 divide-y divide-line">
            {ledger.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-4 py-3 text-[15px]">
                <span><span className="block font-medium">{REASON[l.reason]}</span><span className="block text-sm text-muted">{fmtDate(l.createdAt)}{l.reason === "TEST" && l.ref ? ` · ${l.ref}` : ""}{l.reason === "PURCHASE" ? ` · ${planById(orders.find((o) => o.id === l.ref)?.planId ?? "")?.name ?? ""}` : ""}</span></span>
                <span className={cx("font-display text-lg font-bold tabular-nums", l.delta > 0 ? "text-pass" : "text-ink")}>{l.delta > 0 ? `+${l.delta}` : l.delta}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
