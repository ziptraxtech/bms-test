import { redirect } from "next/navigation";
import { CheckCircle2, Laptop, XCircle } from "lucide-react";
import { accountForSession } from "@/lib/auth";
import { profileComplete } from "@/lib/profile";
import { prisma } from "@/lib/db";
import { withBase } from "@/lib/paths";
import { normaliseCode, showCode, validCode } from "@/lib/connect";
import { parseAgentNetwork } from "@/lib/products/agentNetwork";
import { PublicShell } from "@/components/PublicShell";
import { Button, Card, LinkButton, Notice, fmtDate } from "@/components/ui";
import { answerConnect } from "../actions";

export const metadata = { title: "Connect a laptop" };
export const dynamic = "force-dynamic";

export default async function ConnectPage({ params }: { params: Promise<{ code: string }> }) {
  const code = normaliseCode((await params).code);
  const here = `/connect/${code}`;
  const { clerkId, user } = await accountForSession();
  if (!clerkId) redirect(`/sign-in?redirect_url=${encodeURIComponent(withBase(here))}`);
  if (!user || !profileComplete(user)) redirect("/onboarding");

  const r = validCode(code) ? await prisma.agentConnect.findUnique({ where: { code } }) : null;
  const mine = r?.userId === user.id;
  const expired = !!r && r.expiresAt < new Date();
  const net = parseAgentNetwork(r?.network);

  let body: React.ReactNode;
  if (!r || (r.userId && !mine)) {
    body = <Done icon="fail" title="This link isn't valid">Run the setup command on the laptop again and use the link it opens.</Done>;
  } else if (r.approvedAt && mine) {
    body = (
      <Done icon="pass" title={`${r.name} is connected`}>
        {r.claimedAt ? "The laptop has picked up its key and is waiting for tests." : "Go back to the laptop: it finishes connecting in a few seconds."}{" "}
        Queue a test from <strong>New test</strong> and choose this agent.
        <div className="mt-4 flex flex-wrap gap-2"><LinkButton href="/tests/new">New test</LinkButton><LinkButton href="/agents" variant="secondary">Field agents</LinkButton></div>
      </Done>
    );
  } else if (r.deniedAt) {
    body = <Done icon="fail" title="Not connected">You turned this laptop down. Nothing was added to your account.</Done>;
  } else if (expired) {
    body = <Done icon="fail" title="This link has expired">Links last 10 minutes. Run the setup command on the laptop again.</Done>;
  } else {
    body = (
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-cobalt-50 text-cobalt-600"><Laptop size={22} aria-hidden /></span>
          <div>
            <h1 className="font-display text-xl font-bold">Connect this laptop to your account?</h1>
            <p className="text-muted">It will run the on-site tests you queue, after someone at the laptop types yes.</p>
          </div>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl border border-line bg-surface p-4 text-[15px]">
          <dt className="text-muted">Code</dt><dd className="font-mono text-lg font-bold tracking-widest">{showCode(code)}</dd>
          <dt className="text-muted">Name</dt><dd>{r.name}</dd>
          <dt className="text-muted">System</dt><dd>{r.platform || "unknown"} · agent {r.version || "?"}</dd>
          {net && <><dt className="text-muted">Network</dt><dd className="font-mono">{net.cidr}</dd></>}
          <dt className="text-muted">Asked</dt><dd>{fmtDate(r.createdAt)}</dd>
        </dl>
        <Notice tone="warn">Only connect a laptop you are setting up yourself, right now, and check the code matches the one on its screen. If someone sent you this link, turn it down.</Notice>
        <form action={answerConnect} className="flex flex-wrap gap-2">
          <input type="hidden" name="code" value={code} />
          <Button name="answer" value="connect">Connect {r.name}</Button>
          <Button name="answer" value="deny" variant="secondary">This isn&apos;t mine</Button>
        </form>
        <p className="text-sm text-muted">Signed in as {user.email}. The agent can be removed any time from Field agents.</p>
      </div>
    );
  }

  return <PublicShell><div className="mx-auto max-w-xl"><Card>{body}</Card></div></PublicShell>;
}

function Done({ icon, title, children }: { icon: "pass" | "fail"; title: string; children: React.ReactNode }) {
  const Icon = icon === "pass" ? CheckCircle2 : XCircle;
  return (
    <div className="flex items-start gap-3">
      <Icon size={28} className={icon === "pass" ? "shrink-0 text-pass" : "shrink-0 text-fail"} aria-hidden />
      <div><h1 className="font-display text-xl font-bold">{title}</h1><div className="mt-1 text-muted">{children}</div></div>
    </div>
  );
}
