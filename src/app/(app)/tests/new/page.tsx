import Link from "next/link";
import { BatteryCharging, Cable, Factory } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PRODUCTS, productOf } from "@/lib/products";
import { PageHeader, cx } from "@/components/ui";
import { TestWizard } from "@/components/TestWizard";
import { SiteTestForm } from "@/components/SiteTestForm";

export const metadata = { title: "New test" };
const ICONS = { bms: BatteryCharging, ev_charger: Cable, bess_ems: Factory } as const;

export default async function NewTest({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const user = await requireUser();
  const product = productOf((await searchParams).product || "bms");
  const agents = product.runsOn === "agent"
    ? (await prisma.agent.findMany({ where: { userId: user.id, revokedAt: null }, orderBy: { lastSeenAt: "desc" } }))
      .map((a) => ({ id: a.id, name: a.name, online: !!a.lastSeenAt && Date.now() - a.lastSeenAt.getTime() < 60_000 }))
    : [];

  return (
    <>
      <PageHeader title="New test" subtitle={`${product.label} · ${product.standard}`} />
      <nav className="mb-6 grid gap-3 sm:grid-cols-3" aria-label="What are you testing?">
        {PRODUCTS.map((p) => {
          const Icon = ICONS[p.id];
          const on = p.id === product.id;
          return (
            <Link key={p.id} href={`/tests/new?product=${p.id}`} aria-current={on ? "page" : undefined}
              className={cx("flex items-start gap-3 rounded-xl border p-4", on ? "border-cobalt-600 bg-white ring-2 ring-cobalt-600" : "border-line bg-white hover:border-cobalt-200")}>
              <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-lg", on ? "bg-cobalt-600 text-white" : "bg-surface text-muted")}><Icon size={20} aria-hidden /></span>
              <span><span className="block font-semibold">{p.label}</span>
                <span className="block text-[13px] text-muted">{p.runsOn === "browser" ? "Bluetooth, from this browser" : "Wi-Fi and network, via a field agent"} · {p.tests.length} checks</span></span>
            </Link>
          );
        })}
      </nav>
      {product.runsOn === "browser"
        ? <TestWizard credits={user.credits} unlimited={user.role === "ADMIN"} />
        : <SiteTestForm key={product.id} product={product} agents={agents} credits={user.credits} unlimited={user.role === "ADMIN"} />}
    </>
  );
}
