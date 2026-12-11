import Link from "next/link";
import { BatteryCharging, QrCode } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { liveTestAllowance } from "@/lib/entitlements";
import { productOf } from "@/lib/products";
import { Card, Empty, LinkButton, PageHeader, Stat, VerdictBadge, fmtDate } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requireUser();
  const admin = user.role === "ADMIN";
  const where = admin ? {} : { userId: user.id };
  const [total, live, byVerdict, recent] = await Promise.all([
    prisma.report.count({ where }),
    prisma.report.count({ where: { ...where, simulated: false } }),
    prisma.report.groupBy({ by: ["verdict"], where: { ...where, simulated: false }, _count: true }),
    prisma.report.findMany({ where, orderBy: { createdAt: "desc" }, take: 8,
      select: { id: true, productType: true, assetId: true, bmsModel: true, verdict: true, grade: true, simulated: true, createdAt: true } }),
  ]);
  const count = (v: string) => byVerdict.find((x) => x.verdict === v)?._count ?? 0;

  const allowance = await liveTestAllowance(user);
  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(" ")[0]}`} subtitle={admin ? "Admin view: figures cover every account." : "Your testing at a glance."}
        actions={<><LinkButton href="/verify" variant="secondary"><QrCode size={18} aria-hidden /> Verify</LinkButton><LinkButton href="/tests/new"><BatteryCharging size={18} aria-hidden /> New test</LinkButton></>} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {admin || user.credits > 0
          ? <Stat label="Live-test credits" value={admin ? "∞" : user.credits} note={<Link className="font-semibold text-cobalt-600" href="/billing">Buy more</Link>} />
          : <Stat label="Free wireless test" value={allowance.freeLeft ? "Available" : "Used"} note={<>One per account · <Link className="font-semibold text-cobalt-600" href="/billing">buy credits</Link></>} />}
        <Stat label="Live reports" value={live} note={`${total - live} simulator runs`} />
        <Stat label="Unfit packs" value={count("UNFIT")} note="Failed at least one access or command check" />
        <Stat label="Fit packs" value={count("FIT")} note={`${count("CONDITIONAL")} conditional`} />
      </div>

      <Card className="mt-6" title="Recent reports" action={<Link href="/reports" className="text-sm font-semibold text-cobalt-600">All reports</Link>}>
        {recent.length === 0 ? (
          <Empty title="No reports yet">Start with the simulator to see a full report, then test a real pack.
            <div className="mt-4"><LinkButton href="/tests/new">Run your first test</LinkButton></div></Empty>
        ) : (
          <ul className="-my-2 divide-y divide-line">
            {recent.map((r) => (
              <li key={r.id}>
                <Link href={`/reports/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 hover:bg-surface/60 sm:flex-nowrap">
                  <span className="w-12 font-display text-lg font-bold">{r.grade}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.assetId}</span>
                    <span className="block truncate text-sm text-muted">{productOf(r.productType).short}{r.bmsModel ? ` · ${r.bmsModel}` : ""} · {r.id}{r.simulated && " · simulated"}</span>
                  </span>
                  <VerdictBadge verdict={r.verdict} />
                  <span className="w-full text-sm text-muted sm:w-40 sm:text-right">{fmtDate(r.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
