"use client";
import { withBase } from "@/lib/paths";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send, ShieldAlert } from "lucide-react";
import { Button, Card, Field, Input, Notice, Select, Textarea, cx } from "./ui";
import { scopeError } from "@/lib/products/scope";
import type { ProductDef } from "@/lib/products";

import { AgentNetworkPicker, defaultScope, type AgentOpt } from "./AgentNetworkPicker";

export function SiteTestForm({ product, agents, allowance }: { product: ProductDef; agents: AgentOpt[]; allowance: { canRun: boolean; note: string } }) {
  const router = useRouter();
  const charger = product.id === "ev_charger";
  const firstAgent = agents.find((a) => a.online)?.id ?? agents[0]?.id ?? "";
  const [f, setF] = useState({
    agentId: firstAgent,
    assetId: "", siteName: "", scope: defaultScope(agents, firstAgent), targets: "", oem: "", model: "", tester: "", assetSsid: "", assetBleName: "",
    defaultConfig: false, authorised: false, ocppTransport: "unknown", ocppProfile: "", remoteCommandAuth: "unknown", signedFirmware: "unknown", testerNetwork: "it_or_guest",
    chipset: "", profiles: "", services: "", pairingMethod: "", commands: "",
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const scopeMsg = f.scope ? scopeError(f.scope) : null;
  const agent = agents.find((a) => a.id === f.agentId);
  function pickAgent(id: string) {
    const keep = f.scope && f.scope !== defaultScope(agents, f.agentId);
    setF({ ...f, agentId: id, scope: keep ? f.scope : defaultScope(agents, id), targets: keep ? f.targets : "" });
  }

  async function submit() {
    setBusy(true); setErr("");
    const r = await fetch(withBase("/api/jobs"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productType: product.id, agentId: f.agentId, assetId: f.assetId, siteName: f.siteName, scope: f.scope, targets: f.targets,
        oem: f.oem, model: f.model, tester: f.tester, assetSsid: f.assetSsid, assetBleName: f.assetBleName,
        defaultConfig: f.defaultConfig, authorised: f.authorised,
        disclosure: { chipset: f.chipset, profiles: f.profiles, services: f.services, pairingMethod: f.pairingMethod, commands: f.commands },
        ...(charger ? { ocpp: { transport: f.ocppTransport, securityProfile: f.ocppProfile === "" ? null : Number(f.ocppProfile), remoteCommandAuth: f.remoteCommandAuth, signedFirmware: f.signedFirmware } } : { testerNetwork: f.testerNetwork }),
      }),
    });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(b.error || "Could not queue the test.");
    router.push(`/jobs/${b.id}`);
  }

  if (!agents.length) {
    return <Notice tone="warn">No field agent is paired yet. <Link className="font-semibold text-cobalt-600" href="/agents">Pair an agent</Link> on the laptop or Raspberry Pi going to site, then come back.</Notice>;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Site and asset">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={product.assetLabel} htmlFor="asset"><Input id="asset" value={f.assetId} onChange={set("assetId")} placeholder={charger ? "e.g. ZB-DC60-0042" : "e.g. EMS-GGN-01"} /></Field>
            <Field label="Site name" htmlFor="site"><Input id="site" value={f.siteName} onChange={set("siteName")} placeholder="e.g. Sector 44 hub, Gurgaon" /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="OEM" htmlFor="oem"><Input id="oem" value={f.oem} onChange={set("oem")} /></Field>
            <Field label="Model" htmlFor="model"><Input id="model" value={f.model} onChange={set("model")} /></Field>
          </div>
          <AgentNetworkPicker agent={agent} scope={f.scope} targets={f.targets}
            onScope={(scope) => setF({ ...f, scope })} onTargets={(targets) => setF({ ...f, targets })} />
          <Field label="Network to scan" htmlFor="scope" hint="The site LAN range the agent is plugged into, e.g. 192.168.1.0/24, or a list of IPs. Private addresses only, /24 at most." error={scopeMsg ?? undefined}>
            <Input id="scope" value={f.scope} onChange={set("scope")} placeholder="192.168.1.0/24" className="font-mono" />
          </Field>
          <Field label={charger ? "Charger IP address(es)" : "Key device IPs (EMS, PCS, BMS gateway)"} htmlFor="targets" hint={charger ? "The checks on the charger itself use these. Leave blank if unknown: the rest of the scan still runs." : "Optional. Every device in range counts for a BESS site."}>
            <Input id="targets" value={f.targets} onChange={set("targets")} placeholder="192.168.1.20" className="font-mono" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={charger ? "Charger's own hotspot SSID" : "EMS hotspot SSID"} htmlFor="ssid" hint="If it broadcasts one"><Input id="ssid" value={f.assetSsid} onChange={set("assetSsid")} /></Field>
            <Field label="Bluetooth name" htmlFor="ble" hint="If it advertises one"><Input id="ble" value={f.assetBleName} onChange={set("assetBleName")} /></Field>
          </div>
          {charger ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="OCPP transport (from the CMS)" htmlFor="ocppT">
                <Select id="ocppT" value={f.ocppTransport} onChange={set("ocppTransport")}><option value="unknown">Not known</option><option value="wss">wss:// (TLS)</option><option value="ws">ws:// (unencrypted)</option></Select>
              </Field>
              <Field label="OCPP security profile" htmlFor="ocppP">
                <Select id="ocppP" value={f.ocppProfile} onChange={set("ocppProfile")}><option value="">Not known</option><option value="1">1 · password, no TLS</option><option value="2">2 · TLS + password</option><option value="3">3 · TLS + client certificate</option></Select>
              </Field>
              <Field label="Remote commands need an authorized operator" htmlFor="rca" hint="In the CMS: who can reset, unlock, reconfigure or update the charger">
                <Select id="rca" value={f.remoteCommandAuth} onChange={set("remoteCommandAuth")}><option value="unknown">Not checked</option><option value="yes">Yes, named operators, logged</option><option value="no">No, any CMS user</option></Select>
              </Field>
              <Field label="Firmware pushed as signed updates" htmlFor="sfw" hint="OCPP SignedUpdateFirmware">
                <Select id="sfw" value={f.signedFirmware} onChange={set("signedFirmware")}><option value="unknown">Not checked</option><option value="yes">Yes</option><option value="no">No</option></Select>
              </Field>
            </div>
          ) : (
            <Field label="Which network is the agent plugged into?" htmlFor="net">
              <Select id="net" value={f.testerNetwork} onChange={set("testerNetwork")}><option value="it_or_guest">Office, IT or guest network</option><option value="ot">The site's control (OT) network</option></Select>
            </Field>
          )}
        </div>
      </Card>

      <div className="space-y-6">
        <Card title="Disclosure and authorization">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Chipset / controller" htmlFor="c1"><Input id="c1" value={f.chipset} onChange={set("chipset")} /></Field>
              <Field label="Wireless and network interfaces" htmlFor="c2"><Input id="c2" value={f.profiles} onChange={set("profiles")} placeholder="Wi-Fi, Ethernet, BLE, 4G" /></Field>
            </div>
            <Field label="Exposed services and ports" htmlFor="c3"><Input id="c3" value={f.services} onChange={set("services")} placeholder="HTTPS 443, Modbus 502…" /></Field>
            <Field label="Intended authentication" htmlFor="c4"><Input id="c4" value={f.pairingMethod} onChange={set("pairingMethod")} placeholder="Unique admin password, client certificates…" /></Field>
            <Field label="Commands reachable on the local network" htmlFor="c5"><Textarea id="c5" value={f.commands} onChange={set("commands")} /></Field>
            {[["defaultConfig", "The equipment is in its as-delivered configuration."], ["authorised", "I have the site owner's written authorization to scan this network and these devices."]].map(([k, t]) => (
              <label key={k} className="flex cursor-pointer gap-3 rounded-lg border border-line p-3 has-[:checked]:border-cobalt-500 has-[:checked]:bg-cobalt-50">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-cobalt-600" checked={f[k as "authorised"]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />
                <span className="text-[15px]">{t}</span>
              </label>
            ))}
          </div>
        </Card>
        <Card title="Send to agent">
          <Field label="Agent" htmlFor="agent">
            <Select id="agent" value={f.agentId} onChange={(e) => pickAgent(e.target.value)}>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.online ? "online" : "offline"}</option>)}
            </Select>
          </Field>
          <p className={cx("mt-3 flex gap-2 text-sm", "text-muted")}><ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
            The agent only touches the addresses above, refuses public IPs, never writes to a device and never tries passwords. The tester confirms on site before it starts.</p>
          <p className="mt-2 text-sm text-muted">{allowance.note}</p>
          {err && <div className="mt-4"><Notice tone="fail">{err}</Notice></div>}
          <Button className="mt-4 w-full" onClick={submit} disabled={busy || !f.authorised || !f.assetId || !f.siteName || !f.scope || !!scopeMsg}>
            <Send size={18} aria-hidden /> {busy ? "Queuing…" : "Queue the on-site test"}
          </Button>
        </Card>
      </div>
    </div>
  );
}
