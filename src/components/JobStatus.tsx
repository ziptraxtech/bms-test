"use client";
import { withBase } from "@/lib/paths";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Radio, XCircle } from "lucide-react";
import { Button, Notice } from "./ui";

type S = { status: "QUEUED" | "RUNNING" | "DONE" | "FAILED" | "CANCELLED"; error: string | null; reportId: string | null; agentLastSeen: string | null };

const STEPS = [
  { key: "QUEUED", label: "Waiting for the agent", detail: "The agent picks the test up within about 10 seconds of being online." },
  { key: "RUNNING", label: "Testing on site", detail: "Tester confirmed on site; the agent is running the test. Usually 1–3 minutes, or the capture length you set." },
  { key: "DONE", label: "Report issued", detail: "Graded, signed and stored." },
] as const;

export function JobStatus({ id, initial }: { id: string; initial: S }) {
  const router = useRouter();
  const [s, setS] = useState<S>(initial);

  useEffect(() => {
    if (["DONE", "FAILED", "CANCELLED"].includes(s.status)) {
      if (s.status === "DONE" && s.reportId) router.push(`/reports/${s.reportId}?issued=1`);
      return;
    }
    const t = setTimeout(async () => {
      const r = await fetch(withBase(`/api/jobs/${id}`), { cache: "no-store" });
      if (r.ok) setS(await r.json());
    }, 3000);
    return () => clearTimeout(t);
  }, [s, id, router]);

  const at = STEPS.findIndex((x) => x.key === s.status);
  const agentOnline = !!s.agentLastSeen && Date.now() - new Date(s.agentLastSeen).getTime() < 60_000;

  if (s.status === "FAILED" || s.status === "CANCELLED") {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3"><XCircle className="text-fail" size={28} aria-hidden /><p className="font-display text-2xl font-bold">{s.status === "FAILED" ? "The test did not finish" : "Cancelled"}</p></div>
        {s.error && <Notice tone="fail">{s.error}</Notice>}
        <Button variant="secondary" onClick={() => router.push("/tests/new")}>Start a new test</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ol className="space-y-4">
        {STEPS.map((step, i) => (
          <li key={step.key} className="flex gap-3">
            {i < at || s.status === "DONE" ? <CheckCircle2 className="mt-0.5 shrink-0 text-pass" size={22} aria-hidden />
              : i === at ? <Loader2 className="mt-0.5 shrink-0 animate-spin text-cobalt-600" size={22} aria-hidden />
              : <span className="mt-1 h-4 w-4 shrink-0 rounded-full border-2 border-line" aria-hidden />}
            <span><span className={i <= at ? "font-semibold" : "text-muted"}>{step.label}</span><span className="block text-sm text-muted">{step.detail}</span></span>
          </li>
        ))}
      </ol>
      {s.status === "QUEUED" && (
        <Notice tone={agentOnline ? "info" : "warn"}>
          <span className="inline-flex items-center gap-1.5"><Radio size={14} aria-hidden /> {agentOnline ? "Agent is online." : "Agent is offline."}</span>{" "}
          {agentOnline ? "Confirm the test in its terminal when it asks." : "Start it on site with: zipsure-agent run"}
        </Notice>
      )}
      {s.status === "QUEUED" && (
        <Button variant="danger" onClick={async () => { const r = await fetch(withBase(`/api/jobs/${id}`), { method: "DELETE" }); if (r.ok) setS({ ...s, status: "CANCELLED", error: "Cancelled from the web app." }); }}>
          Cancel test
        </Button>
      )}
    </div>
  );
}
