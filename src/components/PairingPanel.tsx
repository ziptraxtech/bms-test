"use client";
import { withBase } from "@/lib/paths";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button, Notice } from "./ui";

const INSTALL = `pip install "zipsure-agent @ git+https://github.com/ziptraxtech/bms-test.git#subdirectory=agent"`;

export function PairingPanel({ server }: { server: string }) {
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function make() {
    setBusy(true); setErr("");
    const r = await fetch(withBase("/api/agents/pairing-code"), { method: "POST" });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) setCode(b); else setErr(b.error || "Could not create a code.");
  }

  const cmd = code ? `zipsure-agent pair --server ${server} --code ${code.code}` : "";
  return (
    <div className="space-y-4">
      <ol className="list-decimal space-y-1.5 pl-5 text-[15px]">
        <li>On the laptop or Raspberry Pi going to site, install the agent (Python 3.9+):
          <pre className="mt-1.5 overflow-x-auto rounded-lg bg-surface p-2.5 font-mono text-[13px]">{INSTALL}</pre>
          <span className="text-sm text-muted">For Bluetooth tests, use <code className="font-mono">zipsure-agent[ble]</code> in place of <code className="font-mono">zipsure-agent</code>.</span></li>
        <li>Make a pairing code here, then run the command it shows. The code works once, for 10 minutes.</li>
        <li>On site, run <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[13px]">zipsure-agent run</code>. It picks up tests you queue and asks for confirmation before each one.</li>
      </ol>
      <Button onClick={make} disabled={busy}><KeyRound size={18} aria-hidden /> {busy ? "Making code…" : code ? "Make another code" : "Make a pairing code"}</Button>
      {code && (
        <div className="rounded-xl border border-cobalt-200 bg-cobalt-50 p-4">
          <p className="text-sm text-muted">Pairing code, valid until {new Date(code.expiresAt).toLocaleTimeString("en-IN")}</p>
          <p className="mt-1 font-mono text-3xl font-bold tracking-[0.2em]">{code.code}</p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-white p-3 font-mono text-[13px]">{cmd}</pre>
          <Button variant="secondary" className="mt-2" onClick={() => navigator.clipboard.writeText(cmd).catch(() => {})}>Copy command</Button>
        </div>
      )}
      {err && <Notice tone="fail">{err}</Notice>}
    </div>
  );
}
