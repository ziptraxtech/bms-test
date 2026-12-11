import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { planById, rupees } from "@/lib/plans";
import { adminSetRole } from "../../actions";
import { GrantForm, GrantPlanForm } from "@/components/GrantForm";
import { Card, Input, PageHeader, Stat, fmtDate } from "@/components/ui";

export const metadata = { title: "Admin" };

export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireAdmin();
  const { q = "" } = await searchParams;
  const since = new Date(Date.now() - 30 * 864e5);
  const [users, orders, liveTests, revenue] = await Promise.all([
    prisma.user.findMany({
      where: q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }, { organisation: { contains: q, mode: "insensitive" } }, { phone: { contains: q.replace(/\s/g, "") } }, { evBrand: { contains: q, mode: "insensitive" } }] } : {},
      orderBy: { createdAt: "desc" }, take: 50,
      select: { id: true, name: true, email: true, organisation: true, accountType: true, gstin: true, role: true, credits: true, createdAt: true, phone: true, phoneVerified: true, evBrand: true, evModel: true, _count: { select: { reports: true } } },
    }),
    prisma.order.findMany({ where: { status: "PAID" }, orderBy: { paidAt: "desc" }, take: 10, include: { user: { select: { email: true } } } }),
    prisma.report.count({ where: { simulated: false, createdAt: { gte: since } } }),
    prisma.order.aggregate({ where: { status: "PAID", paidAt: { gte: since } }, _sum: { amountPaise: true } }),
  ]);

  return (
    <>
      <PageHeader title="Admin" subtitle="Accounts, credits and payments." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Revenue, last 30 days" value={rupees(revenue._sum.amountPaise ?? 0)} note="Paid Razorpay orders, excl. GST" />
        <Stat label="Live tests, last 30 days" value={liveTests} />
        <Stat label="Accounts" value={users.length === 50 ? "50+" : users.length} />
      </div>

      <Card className="mt-6" title="Accounts" action={<form><Input name="q" defaultValue={q} placeholder="Search name, email, organisation" aria-label="Search accounts" className="w-64" /></form>}>
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[760px] text-[15px]">
            <thead className="text-left text-[13px] text-muted"><tr><th className="px-5 py-2 font-medium">Account</th><th className="px-5 py-2 font-medium">Reports</th><th className="px-5 py-2 text-right font-medium">Credits</th><th className="px-5 py-2 font-medium">Add credits / annual plan</th><th className="px-5 py-2 font-medium">Role</th></tr></thead>
            <tbody className="divide-y divide-line">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-5 py-3"><span className="block font-medium">{u.name}</span><span className="block text-sm text-muted">{u.email}{u.organisation && ` · ${u.organisation}`} · {u.accountType === "business" ? "Business" : "Individual"}{u.gstin ? ` · GSTIN ${u.gstin}` : ""}</span><span className="block text-sm text-muted">{u.phone ?? "No mobile"}{u.phone && (u.phoneVerified ? " ✓ verified" : " (unverified)")} · {u.evBrand ? `${u.evBrand} ${u.evModel ?? ""}` : "No EV on file"}</span></td>
                  <td className="px-5 py-3 tabular-nums">{u._count.reports}</td>
                  <td className="px-5 py-3 text-right font-display font-bold tabular-nums">{u.role === "ADMIN" ? "∞" : u.credits}</td>
                  <td className="space-y-2 px-5 py-3"><GrantForm userId={u.id} /><GrantPlanForm userId={u.id} /></td>
                  <td className="px-5 py-3">
                    {u.id === me.id ? <span className="text-sm text-muted">You (admin)</span> : (
                      <form action={adminSetRole}>
                        <input type="hidden" name="userId" value={u.id} />
                        <input type="hidden" name="role" value={u.role === "ADMIN" ? "USER" : "ADMIN"} />
                        <button className="min-h-11 text-sm font-semibold text-cobalt-600">{u.role === "ADMIN" ? "Remove admin" : "Make admin"}</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-6" title="Recent payments">
        {orders.length === 0 ? <p className="text-muted">No paid orders yet.</p> : (
          <ul className="-my-2 divide-y divide-line">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[15px]">
                <span><span className="block font-medium">{o.user.email}</span><span className="block text-sm text-muted">{planById(o.planId)?.name} · {o.razorpayPaymentId} · {fmtDate(o.paidAt ?? o.createdAt)}</span></span>
                <span className="font-display font-bold">{rupees(o.amountPaise)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
