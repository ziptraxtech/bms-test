"use client";
import { withBase } from "@/lib/paths";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send, ShieldAlert } from "lucide-react";
import { Button, Card, Field, Input, Notice, Select } from "./ui";
import { scopeError } from "@/lib/products/scope";
import { IOT_CATEGORIES, type IotCategory } from "@/lib/products/iot";

import { AgentNetworkPicker, defaultScope, type AgentOpt } from "./AgentNetworkPicker";

const YN = ({ id, value, onChange, yes = "Yes", no = "No" }: { id: string; value: string; onChange: (v: string) => void; yes?: string; no?: string }) => (
  <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="unknown">Not evidenced</option><option value="yes">{yes}</option><option value="no">{no}</option>
  </Select>
);

/** Wi-Fi and connected devices: solar dongles, ACs, appliances, smart meters, gateways, Zeflash and home batteries. */
export function IotTestForm({ agents, allowance }: { agents: AgentOpt[]; allowance: { canRun: boolean; note: string } }) {
  const router = useRouter();
  const firstAgent = agents.find((a) => a.online)?.id ?? agents[0]?.id ?? "";
  const [f, setF] = useState({
    agentId: firstAgent,
    deviceCategory: "solar_dongle" as IotCategory, assetId: "", siteName: "", oem: "", model: "", tester: "",
    scope: defaultScope(agents, firstAgent), targets: "", assetSsid: "", assetBleName: "",
    wifi: true, lan: false, ble: false, cellular: false,
    uniquePassword: "unknown", cloudTls: "unknown", signedOta: "unknown", firmwareVersion: "", advisories: "not_checked",
    vdpUrl: "", supportUntil: "", readingsPlausible: "not_checked", perDeviceCert: "unknown", privateApn: "unknown", secureBoot: "unknown",
    chipset: "", profiles: "", services: "", pairingMethod: "", commands: "",
    defaultConfig: false, authorised: false,
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const val = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const scopeMsg = f.scope ? scopeError(f.scope) : null;
  const agent = agents.find((a) => a.id === f.agentId);
  function pickAgent(id: string) {
    const keep = f.scope && f.scope !== defaultScope(agents, f.agentId);
    setF({ ...f, agentId: id, scope: keep ? f.scope : defaultScope(agents, id), targets: keep ? f.targets : "" });
  }
  const cellularOnly = f.cellular && !f.wifi && !f.lan;

  function pickCategory(c: IotCategory) {
    // Sensible defaults per device type; the tester can change them.
    const cell = c === "telematics";
    setF({ ...f, deviceCategory: c, cellular: cell || f.cellular, wifi: cell ? false : f.wifi, lan: c === "gateway" || c === "smart_meter" ? true : f.lan });
  }

  async function submit() {
    setBusy(true); setErr("");
    const r = await fetch(withBase("/api/jobs"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productType: "iot_device", agentId: f.agentId, assetId: f.assetId, siteName: f.siteName, scope: f.scope, targets: f.targets,
        oem: f.oem, model: f.model, tester: f.tester, assetSsid: f.assetSsid, assetBleName: f.assetBleName,
        defaultConfig: f.defaultConfig, authorised: f.authorised, deviceCategory: f.deviceCategory,
        connectivity: { wifi: f.wifi, lan: f.lan, ble: f.ble, cellular: f.cellular },
        evidence: {
          uniquePassword: f.uniquePassword, cloudTls: f.cloudTls, signedOta: f.signedOta, firmwareVersion: f.firmwareVersion, advisories: f.advisories,
          vdpUrl: f.vdpUrl, supportUntil: f.supportUntil, readingsPlausible: f.readingsPlausible, perDeviceCert: f.perDeviceCert, privateApn: f.privateApn, secureBoot: f.secureBoot,
        },
        disclosure: { chipset: f.chipset, profiles: f.profiles, services: f.services, pairingMethod: f.pairingMethod, commands: f.commands },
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

  const box = (k: "wifi" | "lan" | "ble" | "cellular", label: string) => (
    <label key={k} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 has-[:checked]:border-cobalt-500 has-[:checked]:bg-cobalt-50">
      <input type="checkbox" className="h-4 w-4 accent-cobalt-600" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} /> <span className="text-[15px]">{label}</span>
    </label>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card title="Device">
          <div className="space-y-4">
            <Field label="Device type" htmlFor="cat">
              <Select id="cat" value={f.deviceCategory} onChange={(e) => pickCategory(e.target.value as IotCategory)}>
                {Object.entries(IOT_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Device serial" htmlFor="asset"><Input id="asset" value={f.assetId} onChange={set("assetId")} placeholder="e.g. WL-2311-00841" /></Field>
              <Field label="Site or owner" htmlFor="site"><Input id="site" value={f.siteName} onChange={set("siteName")} placeholder="e.g. Rooftop, Plot 12, Noida" /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Maker" htmlFor="oem"><Input id="oem" value={f.oem} onChange={set("oem")} /></Field>
              <Field label="Model" htmlFor="model"><Input id="model" value={f.model} onChange={set("model")} /></Field>
              <Field label="Tester" htmlFor="tester"><Input id="tester" value={f.tester} onChange={set("tester")} placeholder="Your name" /></Field>
            </div>
            <div><p className="mb-2 text-sm font-medium">How it connects</p>
              <div className="flex flex-wrap gap-2">{box("wifi", "Wi-Fi")}{box("lan", "Ethernet / RS-485 gateway")}{box("ble", "Bluetooth")}{box("cellular", "SIM / cellular")}</div></div>
          </div>
        </Card>

        <Card title="What the agent scans">
          <div className="space-y-4">
            {!cellularOnly && <AgentNetworkPicker agent={agent} scope={f.scope} targets={f.targets} multiple={false}
              onScope={(scope) => setF({ ...f, scope })} onTargets={(targets) => setF({ ...f, targets })} />}
            <Field label="Network the device is on" htmlFor="scope" error={scopeMsg ?? undefined}
              hint={cellularOnly ? "Leave blank for a SIM-only device: the agent then checks only the setup hotspot and Bluetooth." : "The local network range, e.g. 192.168.1.0/24, or the device's IP. Private addresses only."}>
              <Input id="scope" value={f.scope} onChange={set("scope")} placeholder={cellularOnly ? "Blank for SIM-only" : "192.168.1.0/24"} className="font-mono" />
            </Field>
            <Field label="Device IP address" htmlFor="targets" hint="Tap a device above, or type its IP. Leave blank to judge every device in range."><Input id="targets" value={f.targets} onChange={set("targets")} placeholder="192.168.1.57" className="font-mono" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Setup hotspot name" htmlFor="ssid" hint="If it broadcasts one"><Input id="ssid" value={f.assetSsid} onChange={set("assetSsid")} placeholder="e.g. AP_1234567" /></Field>
              <Field label="Bluetooth name" htmlFor="ble" hint="If it advertises one"><Input id="ble" value={f.assetBleName} onChange={set("assetBleName")} /></Field>
            </div>
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="Manufacturer evidence">
          <p className="mb-4 text-sm text-muted">What the agent can&apos;t see from outside. Answer from the maker&apos;s documents or the tester&apos;s own checks; the report marks these as declared. &quot;Not evidenced&quot; counts as a warning.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Unique password per unit" htmlFor="e1"><YN id="e1" value={f.uniquePassword} onChange={val("uniquePassword")} yes="Yes, or no password login" no="No, same default for all" /></Field>
            <Field label="Cloud link: TLS, certificate checked" htmlFor="e2"><YN id="e2" value={f.cloudTls} onChange={val("cloudTls")} /></Field>
            <Field label="Firmware updates signed, over HTTPS" htmlFor="e3"><YN id="e3" value={f.signedOta} onChange={val("signedOta")} /></Field>
            <Field label="Secure boot, debug ports locked" htmlFor="e4"><YN id="e4" value={f.secureBoot} onChange={val("secureBoot")} /></Field>
            <Field label="Firmware version" htmlFor="e5"><Input id="e5" value={f.firmwareVersion} onChange={set("firmwareVersion")} placeholder="e.g. 2.4.17" /></Field>
            <Field label="Public advisories for this version" htmlFor="e6">
              <Select id="e6" value={f.advisories} onChange={set("advisories")}><option value="not_checked">Not checked</option><option value="none">None found</option><option value="found">Vulnerabilities published</option></Select>
            </Field>
            <Field label="Vulnerability reporting contact" htmlFor="e7"><Input id="e7" value={f.vdpUrl} onChange={set("vdpUrl")} placeholder="URL or email" /></Field>
            <Field label="Security updates until" htmlFor="e8"><Input id="e8" type="date" value={f.supportUntil} onChange={set("supportUntil")} /></Field>
            <Field label="Readings vs a reference meter" htmlFor="e9">
              <Select id="e9" value={f.readingsPlausible} onChange={set("readingsPlausible")}><option value="not_checked">Not compared</option><option value="yes">Agree</option><option value="no">Disagree</option></Select>
            </Field>
            {f.cellular && <>
              <Field label="Own certificate or key per device" htmlFor="e10"><YN id="e10" value={f.perDeviceCert} onChange={val("perDeviceCert")} /></Field>
              <Field label="Private APN, no public IP" htmlFor="e11"><YN id="e11" value={f.privateApn} onChange={val("privateApn")} /></Field>
            </>}
          </div>
        </Card>

        <Card title="Disclosure and authorization">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Chipset / module" htmlFor="c1"><Input id="c1" value={f.chipset} onChange={set("chipset")} placeholder="e.g. ESP32-C3, Quectel EC200U" /></Field>
              <Field label="Interfaces" htmlFor="c2"><Input id="c2" value={f.profiles} onChange={set("profiles")} placeholder="Wi-Fi, BLE, LTE Cat-1" /></Field>
            </div>
            <Field label="Services and ports" htmlFor="c3"><Input id="c3" value={f.services} onChange={set("services")} placeholder="HTTPS 443 to cloud, Modbus RTU…" /></Field>
            <Field label="Intended authentication" htmlFor="c4"><Input id="c4" value={f.pairingMethod} onChange={set("pairingMethod")} placeholder="App pairing, per-unit password…" /></Field>
            <Field label="Commands reachable locally" htmlFor="c5"><Input id="c5" value={f.commands} onChange={set("commands")} placeholder="Set export limit, on/off…" /></Field>
            {[["defaultConfig", "The device is in its as-delivered configuration."], ["authorised", "I have the owner's written authorization to test this device and scan this network."]].map(([k, t]) => (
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
          <p className="mt-3 flex gap-2 text-sm text-muted"><ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
            Read-only probes on private addresses only. The agent never changes a setting and never tries passwords.</p>
          <p className="mt-2 text-sm text-muted">{allowance.note}</p>
          {err && <div className="mt-4"><Notice tone="fail">{err}</Notice></div>}
          <Button className="mt-4 w-full" onClick={submit} disabled={busy || !f.authorised || !f.assetId || !f.siteName || (!f.scope && !cellularOnly) || !!scopeMsg}>
            <Send size={18} aria-hidden /> {busy ? "Queuing…" : "Queue the device test"}
          </Button>
        </Card>
      </div>
    </div>
  );
}
