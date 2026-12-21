"use client";
import { withBase } from "@/lib/paths";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Scale } from "lucide-react";
import { Button, Card, Field, Input, Notice, Select } from "./ui";

/** Zeflash readings vs the charger's OCPP MeterValues. Both files are read in the browser and graded on the server. */
export function CrossCheckForm({ allowance }: { allowance: { canRun: boolean; note: string } }) {
  const router = useRouter();
  const [f, setF] = useState({ source: "matching", assetId: "", siteName: "", oem: "", model: "", tester: "", authorised: false });
  const [files, setFiles] = useState<{ ocpp: string; zeflash: string; ocppName: string; zeflashName: string }>({ ocpp: "", zeflash: "", ocppName: "", zeflashName: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const upload = f.source === "upload";

  async function read(which: "ocpp" | "zeflash", file: File | undefined) {
    if (!file) return;
    if (file.size > 3_000_000) return setErr(`${file.name} is over 3 MB. Export just the session to compare.`);
    setErr("");
    const text = await file.text();
    setFiles((x) => ({ ...x, [which]: text, [`${which}Name`]: file.name }));
  }

  async function submit() {
    setBusy(true); setErr("");
    const r = await fetch(withBase("/api/crosscheck"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, ocpp: upload ? files.ocpp : "", zeflash: upload ? files.zeflash : "" }),
    });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(b.error || "The cross-check could not be issued.");
    router.push(`/reports/${b.id}?issued=1`);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Charger and session">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Charger serial" htmlFor="asset"><Input id="asset" value={f.assetId} onChange={set("assetId")} placeholder="e.g. ZB-AC7-1190" /></Field>
            <Field label="Site" htmlFor="site"><Input id="site" value={f.siteName} onChange={set("siteName")} placeholder="e.g. Sector 44 hub" /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Charger maker" htmlFor="oem"><Input id="oem" value={f.oem} onChange={set("oem")} /></Field>
            <Field label="Model" htmlFor="model"><Input id="model" value={f.model} onChange={set("model")} /></Field>
            <Field label="Tester" htmlFor="tester"><Input id="tester" value={f.tester} onChange={set("tester")} placeholder="Your name" /></Field>
          </div>
          <Notice tone="info">
            Zeflash measures the session with its own sensors and reports over its own SIM; the charger reports its meter to the CMS over OCPP.
            The two channels share nothing, so a disagreement means a faulty or tampered meter.
          </Notice>
        </div>
      </Card>

      <div className="space-y-6">
        <Card title="Readings to compare">
          <div className="space-y-4">
            <Field label="Data" htmlFor="src">
              <Select id="src" value={f.source} onChange={set("source")}>
                <option value="matching">Sample session: honest charger (free)</option>
                <option value="tampered">Sample session: tampered meter (free)</option>
                <option value="upload">Upload the session&apos;s two files</option>
              </Select>
            </Field>
            {upload && <>
              {([["ocpp", "Charger OCPP log (from the CMS)", ".json,.log,.txt", "OCPP 1.6 or 2.0.1 MeterValues: raw messages, JSON lines, or an export with meterValue entries."],
                 ["zeflash", "Zeflash readings", ".csv,.txt", "CSV with a timestamp column and any of energy_wh / energy_kwh, power_w / power_kw, voltage_v, current_a."]] as const).map(([k, label, accept, hint]) => (
                <Field key={k} label={label} htmlFor={k} hint={hint}>
                  <label htmlFor={k} className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-line px-3 py-3 text-[15px] hover:border-cobalt-300">
                    <FileUp size={18} aria-hidden /> {files[`${k}Name`] || "Choose file"}
                  </label>
                  <input id={k} type="file" accept={accept} className="sr-only" onChange={(e) => read(k, e.target.files?.[0])} />
                </Field>
              ))}
            </>}
          </div>
        </Card>
        <Card title="Issue">
          <label className="flex cursor-pointer gap-3 rounded-lg border border-line p-3 has-[:checked]:border-cobalt-500 has-[:checked]:bg-cobalt-50">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-cobalt-600" checked={f.authorised} onChange={(e) => setF({ ...f, authorised: e.target.checked })} />
            <span className="text-[15px]">I have the charger owner&apos;s authorization to use this charger&apos;s data.</span>
          </label>
          <p className="mt-3 text-sm text-muted">{upload ? allowance.note : "Sample sessions are free and marked as simulated."}</p>
          {err && <div className="mt-4"><Notice tone="fail">{err}</Notice></div>}
          <Button className="mt-4 w-full" onClick={submit} disabled={busy || !f.authorised || !f.assetId || !f.siteName || (upload && (!files.ocpp || !files.zeflash))}>
            <Scale size={18} aria-hidden /> {busy ? "Comparing and signing…" : "Compare and issue signed report"}
          </Button>
        </Card>
      </div>
    </div>
  );
}
