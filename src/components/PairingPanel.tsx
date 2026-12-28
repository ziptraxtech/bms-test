"use client";
import { withBase } from "@/lib/paths";
import { useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { AGENT_PACKAGE, installCommands } from "@/lib/install";
import { Button, Notice, cx } from "./ui";

type Os = "unix" | "windows";

function CopyBox({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="relative">
      <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-white p-3 pr-24 font-mono text-[13px]">{text}</pre>
      <Button variant="secondary" className="absolute right-2 top-2 min-h-9 px-3 py-1.5 text-sm"
        onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }).catch(() => {})}>
        {done ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {done ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

export function PairingPanel({ server }: { server: string }) {
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [os, setOs] = useState<Os>(() => (typeof navigator !== "undefined" && /Win/i.test(navigator.userAgent) ? "windows" : "unix"));

  async function make() {
    setBusy(true); setErr("");
    const r = await fetch(withBase("/api/agents/pairing-code"), { method: "POST" });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) setCode(b); else setErr(b.error || "Could not create a code.");
  }

  const cmds = code ? installCommands(server, code.code) : null;
  return (
    <div className="space-y-4">
      <ol className="list-decimal space-y-1.5 pl-5 text-[15px]">
        <li>On the laptop or Raspberry Pi going to site, open this page and click <strong>Get the setup command</strong>.</li>
        <li>Paste the command into Terminal (Mac, Linux) or PowerShell (Windows) and press Enter. It installs the agent, connects it to your account and starts it. About a minute.</li>
        <li>Leave that window open. Queue tests from <strong>New test</strong>: the form fills in the laptop&apos;s network and the devices it can see.</li>
      </ol>
      <Button onClick={make} disabled={busy}><KeyRound size={18} aria-hidden /> {busy ? "Making…" : code ? "Get a new command" : "Get the setup command"}</Button>
      {code && cmds && (
        <div className="space-y-3 rounded-xl border border-cobalt-200 bg-cobalt-50 p-4">
          <div className="flex gap-1 rounded-lg bg-white p-1 text-sm font-semibold" role="tablist" aria-label="Computer">
            {(["unix", "windows"] as const).map((o) => (
              <button key={o} type="button" role="tab" aria-selected={os === o} onClick={() => setOs(o)}
                className={cx("flex-1 rounded-md px-3 py-1.5", os === o ? "bg-cobalt-600 text-white" : "text-muted hover:text-ink")}>
                {o === "unix" ? "Mac or Linux (Terminal)" : "Windows (PowerShell)"}
              </button>
            ))}
          </div>
          <CopyBox text={cmds[os]} />
          <p className="text-sm text-muted">Works once, until {new Date(code.expiresAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}. Needs Python 3.9+ and git; the command says what to install if either is missing.</p>
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">Other ways</summary>
            <div className="mt-2 space-y-2">
              <p>Install by hand, then pair with code <span className="font-mono font-bold tracking-wider">{code.code}</span>:</p>
              <CopyBox text={`pip install "zipsure-agent[ble] @ ${AGENT_PACKAGE}"\nzipsure-agent pair --server ${server} --code ${code.code}\nzipsure-agent run`} />
            </div>
          </details>
        </div>
      )}
      <div className="space-y-1.5 text-sm text-muted">
        <p>Already set up? Start it again with <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[13px]">~/.zipsure-agent/bin/zipsure-agent run</code>. To update and start it on a Mac or Linux:</p>
        <CopyBox text={`curl -fsSL ${server}/install.sh | sh`} />
      </div>
      {err && <Notice tone="fail">{err}</Notice>}
    </div>
  );
}
