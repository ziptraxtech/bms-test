"use client";
import { withBase } from "@/lib/paths";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { EarOff, Send } from "lucide-react";
import { Button, Card, Field, Input, Notice, Select, Textarea } from "./ui";

interface AgentOpt { id: string; name: string; online: boolean }

/** Grid-scale BESS / solar plants: a listen-only capture on a mirror port, or a capture file from the plant team. */
export function PlantTestForm({ agents, allowance }: { agents: AgentOpt[]; allowance: { canRun: boolean; note: string } }) {
  const router = useRouter();
  const [f, setF] = useState({
    agentId: agents.find((a) => a.online)?.id ?? agents[0]?.id ?? "",
    assetId: "", siteName: "", oem: "", model: "", tester: "", plantType: "bess", capacityMw: "",
    authorisedMasters: "", knownAssets: "", source: "live", iface: "eth1", seconds: "600",
    ciso: "unknown", incidentReporting: "unknown", vendorEvidence: "unknown", authorised: false,
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit() {
    setBusy(true); setErr("");
    const r = await fetch(withBase("/api/jobs"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productType: "grid_plant", agentId: f.agentId, assetId: f.assetId, siteName: f.siteName, oem: f.oem, model: f.model, tester: f.tester,
        plantType: f.plantType, capacityMw: Number(f.capacityMw) || 0, authorisedMasters: f.authorisedMasters, knownAssets: f.knownAssets,
        source: f.source, iface: f.iface, seconds: Number(f.seconds) || 600, authorised: f.authorised,
        governance: { ciso: f.ciso, incidentReporting: f.incidentReporting, vendorEvidence: f.vendorEvidence },
      }),
    });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(b.error || "Could not queue the assessment.");
    router.push(`/jobs/${b.id}`);
  }

  if (!agents.length) {
    return <Notice tone="warn">No field agent is paired yet. <Link className="font-semibold text-cobalt-600" href="/agents">Pair an agent</Link> on the Linux laptop or Raspberry Pi going to the plant, then come back.</Notice>;
  }
  const yn = (k: "ciso" | "incidentReporting" | "vendorEvidence") => (
    <Select id={k} value={f[k]} onChange={set(k)}><option value="unknown">Not confirmed</option><option value="yes">Yes</option><option value="no">No</option></Select>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card title="Plant">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Plant ID" htmlFor="asset"><Input id="asset" value={f.assetId} onChange={set("assetId")} placeholder="e.g. RJ-BESS-250" /></Field>
              <Field label="Plant name" htmlFor="site"><Input id="site" value={f.siteName} onChange={set("siteName")} placeholder="e.g. Bhadla storage block 2" /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Plant type" htmlFor="ptype">
                <Select id="ptype" value={f.plantType} onChange={set("plantType")}><option value="bess">Battery storage</option><option value="solar">Solar</option><option value="hybrid">Hybrid solar + storage</option><option value="substation">Pooling substation</option></Select>
              </Field>
              <Field label="Capacity (MW)" htmlFor="mw"><Input id="mw" inputMode="decimal" value={f.capacityMw} onChange={set("capacityMw")} placeholder="250" /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="EMS / SCADA vendor" htmlFor="oem"><Input id="oem" value={f.oem} onChange={set("oem")} /></Field>
              <Field label="System" htmlFor="model"><Input id="model" value={f.model} onChange={set("model")} /></Field>
              <Field label="Tester" htmlFor="tester"><Input id="tester" value={f.tester} onChange={set("tester")} placeholder="Your name" /></Field>
            </div>
            <Field label="Authorized masters (SCADA, EMS, RTU)" htmlFor="masters" hint="IP addresses allowed to send commands. Commands from any other address fail the test.">
              <Input id="masters" value={f.authorisedMasters} onChange={set("authorisedMasters")} placeholder="10.10.0.5, 10.10.0.6" className="font-mono" />
            </Field>
            <Field label="Asset list for this segment" htmlFor="assets" hint="Optional: every IP expected on the captured network. Others are reported as unknown devices.">
              <Textarea id="assets" value={f.knownAssets} onChange={set("knownAssets")} placeholder="10.10.0.5, 10.10.0.20, 10.10.0.30 …" className="font-mono" />
            </Field>
          </div>
        </Card>
        <Card title="Governance (for the CEA regulations)">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="CISO named" htmlFor="ciso">{yn("ciso")}</Field>
            <Field label="Incident reporting to CERT-In" htmlFor="incidentReporting">{yn("incidentReporting")}</Field>
            <Field label="Vendor security evidence" htmlFor="vendorEvidence">{yn("vendorEvidence")}</Field>
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="Listen-only capture">
          <div className="space-y-4">
            <Notice tone="info">The agent never sends a packet onto the plant network. Connect it to a <b>mirror (SPAN) port</b> or a network tap on the control network, or analyze a capture file the plant team took with tcpdump or Wireshark.</Notice>
            <Field label="Source" htmlFor="src">
              <Select id="src" value={f.source} onChange={set("source")}><option value="live">Live: listen on a mirror port (Linux, run as root)</option><option value="file">Capture file (.pcap / .pcapng)</option></Select>
            </Field>
            {f.source === "live" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Interface on the mirror port" htmlFor="iface"><Input id="iface" value={f.iface} onChange={set("iface")} className="font-mono" /></Field>
                <Field label="Listen for (seconds)" htmlFor="sec" hint="10–30 minutes catches polling cycles"><Input id="sec" inputMode="numeric" value={f.seconds} onChange={set("seconds")} /></Field>
              </div>
            ) : <p className="text-sm text-muted">On site, run <code className="rounded bg-surface px-1">zipsure-agent run --capture plant.pcap</code> with the plant team&apos;s file.</p>}
          </div>
        </Card>
        <Card title="Authorize and send">
          <label className="flex cursor-pointer gap-3 rounded-lg border border-line p-3 has-[:checked]:border-cobalt-500 has-[:checked]:bg-cobalt-50">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-cobalt-600" checked={f.authorised} onChange={(e) => setF({ ...f, authorised: e.target.checked })} />
            <span className="text-[15px]">I have the plant owner&apos;s written authorization to capture traffic on this network.</span>
          </label>
          <div className="mt-4"><Field label="Agent" htmlFor="agent">
            <Select id="agent" value={f.agentId} onChange={set("agentId")}>{agents.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.online ? "online" : "offline"}</option>)}</Select>
          </Field></div>
          <p className="mt-3 flex gap-2 text-sm text-muted"><EarOff size={16} className="mt-0.5 shrink-0" aria-hidden /> Listen-only: no scans, no probes, no writes.</p>
          <p className="mt-2 text-sm text-muted">{allowance.note}</p>
          {err && <div className="mt-4"><Notice tone="fail">{err}</Notice></div>}
          <Button className="mt-4 w-full" onClick={submit} disabled={busy || !f.authorised || !f.assetId || !f.siteName || !f.capacityMw}>
            <Send size={18} aria-hidden /> {busy ? "Queuing…" : "Queue the plant assessment"}
          </Button>
        </Card>
      </div>
    </div>
  );
}
