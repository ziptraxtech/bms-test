"use client";
import { withBase } from "@/lib/paths";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileUp, XCircle } from "lucide-react";
import { Button, Card, Field, Input, Notice, OutcomeBadge, VerdictBadge } from "./ui";
import { QrScanner } from "./QrScanner";
import { REPORT_ID_RE } from "@/lib/ids";
import type { TestOutcome, VerdictName } from "@/lib/bms/types";

interface Result {
  hashOk: boolean; signatureOk: boolean; keyId: string; stored: "match" | "differs" | "missing";
  report: { id: string; bpan: string; assetId: string; productType: string; verdict: VerdictName; grade: string; issuedAt: number; simulated: boolean; oem: string; bmsModel: string; tester: string; tests: { id: number; outcome: TestOutcome }[] };
}

export function VerifyPanel() {
  const router = useRouter();
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState("");

  async function check(file: File) {
    setBusy(true); setErr(""); setRes(null);
    const r = await fetch(withBase("/api/verify"), { method: "POST", body: await file.arrayBuffer(), headers: { "Content-Type": "application/octet-stream" } });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) setErr(b.error || "Could not read that file."); else setRes(b);
  }
  const open = (raw: string) => {
    const m = raw.toUpperCase().match(/ZS[A-Z2-9]{10}/);
    if (m && REPORT_ID_RE.test(m[0])) router.push(`/r/${m[0]}`);
    else setErr("That is not a Zipsure report ID or QR code.");
  };
  const genuine = res && res.hashOk && res.signatureOk && res.stored === "match";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card title="Check a BIN file">
          <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line bg-surface p-6 text-center hover:border-cobalt-500">
            <FileUp className="text-cobalt-600" aria-hidden />
            <span className="font-semibold">{busy ? "Checking…" : "Choose a .bin report file"}</span>
            <span className="text-[13px] text-muted">The file is checked against its own hash, Zipsure&apos;s signature and the stored record.</span>
            <input type="file" accept=".bin,application/octet-stream" className="sr-only" onChange={(e) => e.target.files?.[0] && check(e.target.files[0])} />
          </label>
        </Card>
        <Card title="Scan or type a report">
          <div className="space-y-4">
            <QrScanner label="Scan report QR" onResult={open} />
            <form onSubmit={(e) => { e.preventDefault(); open(id); }} className="flex gap-2">
              <div className="flex-1"><Field label="Report ID" htmlFor="rid"><Input id="rid" value={id} onChange={(e) => setId(e.target.value.toUpperCase())} placeholder="ZS7K2QM9XHPA" className="font-mono" /></Field></div>
              <Button type="submit" className="self-end">Open</Button>
            </form>
          </div>
        </Card>
        {err && <Notice tone="fail">{err}</Notice>}
      </div>

      <Card title="Result">
        {!res ? <p className="text-muted">Results appear here.</p> : (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              {genuine ? <CheckCircle2 className="text-pass" size={32} aria-hidden /> : <XCircle className="text-fail" size={32} aria-hidden />}
              <p className="font-display text-2xl font-bold">{genuine ? "Genuine and unchanged" : !res.hashOk ? "File has been altered" : !res.signatureOk ? "Not signed by Zipsure" : "Not in Zipsure records"}</p>
            </div>
            <ul className="space-y-1.5 text-[15px]">
              {[["File hash", res.hashOk, "matches its contents", "does not match its contents"],
                ["Zipsure signature", res.signatureOk, `valid (key ${res.keyId})`, "invalid or unknown key"],
                ["Stored record", res.stored === "match", "matches", res.stored === "missing" ? "no report with this ID" : "differs from this file"]].map(([l, ok, y, n]) => (
                <li key={l as string} className="flex gap-2"><span className={ok ? "text-pass" : "text-fail"}>{ok ? "✓" : "✗"}</span><span><strong>{l as string}:</strong> {(ok ? y : n) as string}</span></li>
              ))}
            </ul>
            <div className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center gap-3"><VerdictBadge verdict={res.report.verdict} size="lg" /><span className="text-muted">grade {res.report.grade}{res.report.simulated && " · simulated"}</span></div>
              <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1 text-[15px]">
                <dt className="text-muted">Report</dt><dd className="font-mono">{res.report.id}</dd>
                <dt className="text-muted">{res.report.productType === "bms" ? "BPAN" : "Asset"}</dt><dd className="font-mono">{res.report.assetId}</dd>
                <dt className="text-muted">BMS</dt><dd>{[res.report.oem, res.report.bmsModel].filter(Boolean).join(" · ") || "—"}</dd>
                <dt className="text-muted">Issued</dt><dd>{new Date(res.report.issuedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</dd>
              </dl>
              <div className="mt-3 flex flex-wrap gap-1.5">{res.report.tests.map((t) => <span key={t.id} className="inline-flex items-center gap-1 text-xs">C{t.id}<OutcomeBadge outcome={t.outcome} /></span>)}</div>
            </div>
            {res.stored !== "missing" && <Button variant="secondary" onClick={() => router.push(`/r/${res.report.id}`)}>Open the stored report</Button>}
          </div>
        )}
      </Card>
    </div>
  );
}
