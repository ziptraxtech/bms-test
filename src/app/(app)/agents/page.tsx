import { requireUser } from "@/lib/auth";
import { parseAgentNetwork } from "@/lib/products/agentNetwork";
import { appServer } from "@/lib/install";
import { prisma } from "@/lib/db";
import { revokeAgent } from "../../actions";
import { PairingPanel } from "@/components/PairingPanel";
import { Card, Empty, PageHeader, cx, fmtDate } from "@/components/ui";

export const metadata = { title: "Agents" };

const online = (d: Date | null) => !!d && Date.now() - d.getTime() < 60_000;

export default async function Agents() {
  const user = await requireUser();
  const agents = await prisma.agent.findMany({
    where: { userId: user.id }, orderBy: [{ revokedAt: "asc" }, { lastSeenAt: "desc" }],
    include: { _count: { select: { jobs: true } } },
  });
  const server = appServer();

  return (
    <>
      <PageHeader title="Field agents" subtitle="A browser can test Bluetooth but cannot scan a network. For chargers, devices, sites and vehicles, the Zipsure agent on a laptop or Raspberry Pi runs the tests you queue here. Setup is one command, then one click." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card title="Add a laptop"><PairingPanel server={server} /></Card>
        <Card title="Your agents">
          {agents.length === 0 ? <Empty title="No agents yet">Pair one to run on-site tests.</Empty> : (
            <ul className="-my-2 divide-y divide-line">
              {agents.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 font-medium">
                      <span className={cx("h-2.5 w-2.5 rounded-full", a.revokedAt ? "bg-line" : online(a.lastSeenAt) ? "bg-pass" : "bg-warn")} aria-hidden />
                      {a.name}
                    </span>
                    <span className="block text-sm text-muted">
                      {a.revokedAt ? `Revoked ${fmtDate(a.revokedAt)}` : online(a.lastSeenAt) ? "Online now" : a.lastSeenAt ? `Last seen ${fmtDate(a.lastSeenAt)}` : "Never connected"}
                      {" · "}{a.platform || "unknown OS"} · agent {a.version || "?"} · {a._count.jobs} test(s)
                    </span>
                    {!a.revokedAt && parseAgentNetwork(a.network) && (
                      <span className="block text-sm text-muted">On network <span className="font-mono">{parseAgentNetwork(a.network)!.cidr}</span> · {parseAgentNetwork(a.network)!.neighbours.length} device(s) known</span>
                    )}
                  </span>
                  {!a.revokedAt && (
                    <form action={revokeAgent}>
                      <input type="hidden" name="agentId" value={a.id} />
                      <button className="min-h-11 text-sm font-semibold text-fail">Revoke</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
