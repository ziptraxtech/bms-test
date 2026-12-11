"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Ear, Send } from "lucide-react";
import { withBase } from "@/lib/paths";
import { Button, Card, Field, Input, Notice, Select, Textarea } from "./ui";

interface AgentOpt { id: string; name: string; online: boolean }
type YN = "yes" | "no" | "unknown";

const YN_OPTS = (<><option value="unknown">Not known</option><option value="yes">Yes</option><option value="no">No</option></>);

export function VehicleTestForm({ agents, allowance }: { agents: AgentOpt[]; allowance: { canRun: boolean; note: string } }) {
  const router = useRouter();
  const [f, setF] = useState({
    agentId: agents.find((a) => a.online)?.id ?? agents[0]?.id ?? "",
    assetId: "", siteName: "", oem: "", model: "", tester: "",
    vehicleType: "bus_truck", accessPoint: "j1939_diag", source: "socketcan", iface: "can0", bitrate: "250000", seconds: "120",
    active: false, captureListenOnly: false, defaultConfig: false, authorised: false,
    secoc: "unknown" as YN, gateway: "unknown" as YN, diagWritesProtected: "unknown" as YN, telematicsAuth: "unknown" as YN, canDeviceListenOnlyHw: "unknown" as YN, notes: "",
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const check = (k: "active" | "captureListenOnly" | "defaultConfig" | "authorised") => (e: { target: { checked: boolean } }) => setF({ ...f, [k]: e.target.checked });
  const vinOk = /^[A-HJ-NPR-Z0-9]{17}$/.test(f.assetId);

  function vehicle(v: string) {
    // Typical defaults: J1939 at 250 kbit/s for buses and trucks, OBD-II on CAN at 500 kbit/s for cars.
    setF({ ...f, vehicleType: v, bitrate: v === "car" ? "500000" : "250000", accessPoint: v === "car" ? "obd_port" : "j1939_diag" });
  }

  async function submit() {
    setBusy(true); setErr("");
    const r = await fetch(withBase("/api/jobs"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productType: "vehicle_can", agentId: f.agentId, assetId: f.assetId, siteName: f.siteName, oem: f.oem, model: f.model, tester: f.tester,
        vehicleType: f.vehicleType, accessPoint: f.accessPoint, source: f.source, iface: f.iface, bitrate: Number(f.bitrate), seconds: Number(f.seconds),
        active: f.source === "socketcan" && f.active, captureListenOnly: f.captureListenOnly, defaultConfig: f.defaultConfig, authorised: f.authorised,
        disclosure: { secoc: f.secoc, gateway: f.gateway, diagWritesProtected: f.diagWritesProtected, telematicsAuth: f.telematicsAuth, canDeviceListenOnlyHw: f.canDeviceListenOnlyHw, notes: f.notes },
      }),
    });
    const b = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(b.error || "Could not queue the test.");
    router.push(`/jobs/${b.id}`);
  }

  if (!agents.length) {
    return <Notice tone="warn">No field agent is paired yet. <Link className="font-semibold text-cobalt-600" href="/agents">Pair an agent</Link> on the laptop or Raspberry Pi with the CAN adapter, then come back.</Notice>;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Vehicle and capture">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vehicle type" htmlFor="vt">
              <Select id="vt" value={f.vehicleType} onChange={(e) => vehicle(e.target.value)}>
                <option value="bus_truck">E-bus or truck (SAE J1939)</option><option value="car">Car (OBD-II on CAN)</option>
              </Select>
            </Field>
            <Field label="VIN" htmlFor="vin" error={f.assetId && !vinOk ? "17 characters, no I, O or Q" : undefined}>
              <Input id="vin" value={f.assetId} onChange={(e) => setF({ ...f, assetId: e.target.value.toUpperCase() })} maxLength={17} className="font-mono" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Fleet / depot" htmlFor="site"><Input id="site" value={f.siteName} onChange={set("siteName")} /></Field>
            <Field label="OEM" htmlFor="oem"><Input id="oem" value={f.oem} onChange={set("oem")} /></Field>
            <Field label="Model" htmlFor="model"><Input id="model" value={f.model} onChange={set("model")} /></Field>
          </div>
          <Field label="Where is the capture taken?" htmlFor="ap">
            <Select id="ap" value={f.accessPoint} onChange={set("accessPoint")}>
              <option value="obd_port">OBD-II port</option><option value="j1939_diag">J1939 diagnostic connector</option>
              <option value="zeflash">Fitted Zeflash device</option><option value="other">Other tap point</option>
            </Select>
          </Field>
          <Field label="Capture source" htmlFor="src">
            <Select id="src" value={f.source} onChange={set("source")}>
              <option value="socketcan">Live: CAN adapter on the agent (SocketCAN)</option>
              <option value="file">Import: Zeflash or logger export (candump file)</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            {f.source === "socketcan" && <Field label="Interface" htmlFor="if"><Input id="if" value={f.iface} onChange={set("iface")} className="font-mono" /></Field>}
            <Field label="Bitrate" htmlFor="br">
              <Select id="br" value={f.bitrate} onChange={set("bitrate")}>
                {["125000", "250000", "500000", "1000000"].map((b) => <option key={b} value={b}>{Number(b) / 1000} kbit/s</option>)}
              </Select>
            </Field>
            {f.source === "socketcan" && <Field label="Listen for (s)" htmlFor="sec"><Input id="sec" type="number" min={10} max={1800} value={f.seconds} onChange={set("seconds")} /></Field>}
          </div>
          {f.source === "file" ? (
            <label className="flex gap-3 text-[15px]"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-cobalt-600" checked={f.captureListenOnly} onChange={check("captureListenOnly")} />
              The export was captured in listen-only mode (Zeflash TWAI listen-only, or a logger set to silent).</label>
          ) : (
            <label className="flex gap-3 rounded-lg border border-line p-3 text-[15px] has-[:checked]:border-warn has-[:checked]:bg-warn-bg/50">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-cobalt-600" checked={f.active} onChange={check("active")} />
              <span>Also run on-site read-only diagnostic requests (OBD-II VIN and PIDs, UDS read F190, J1939 VIN request). Only with the tester at the vehicle, parked, ignition on. The agent asks again before sending anything.</span>
            </label>
          )}
          <p className="flex gap-2 text-sm text-muted"><Ear size={16} className="mt-0.5 shrink-0" aria-hidden />
            The capture is listen-only: the agent refuses to start unless the CAN controller is in listen-only mode, so it never acknowledges or sends frames.</p>
        </div>
      </Card>

      <div className="space-y-6">
        <Card title="OEM or fleet disclosure">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Messages authenticated (SecOC)?" htmlFor="d1"><Select id="d1" value={f.secoc} onChange={set("secoc")}>{YN_OPTS}</Select></Field>
            <Field label="Gateway between port and vehicle bus?" htmlFor="d2"><Select id="d2" value={f.gateway} onChange={set("gateway")}>{YN_OPTS}</Select></Field>
            <Field label="Diagnostic writes need security access?" htmlFor="d3"><Select id="d3" value={f.diagWritesProtected} onChange={set("diagWritesProtected")}>{YN_OPTS}</Select></Field>
            <Field label="Telematics remote commands authenticated?" htmlFor="d4"><Select id="d4" value={f.telematicsAuth} onChange={set("telematicsAuth")}>{YN_OPTS}</Select></Field>
            <Field label="Fitted 4G CAN devices listen-only in hardware?" htmlFor="d5"><Select id="d5" value={f.canDeviceListenOnlyHw} onChange={set("canDeviceListenOnlyHw")}>{YN_OPTS}</Select></Field>
          </div>
          <div className="mt-4"><Field label="Notes" htmlFor="d6"><Textarea id="d6" value={f.notes} onChange={set("notes")} /></Field></div>
          <div className="mt-4 space-y-2">
            {([["defaultConfig", "The vehicle is in its as-delivered configuration."], ["authorised", "I have the vehicle owner's or fleet operator's written authorization for this test."]] as const).map(([k, t]) => (
              <label key={k} className="flex cursor-pointer gap-3 rounded-lg border border-line p-3 has-[:checked]:border-cobalt-500 has-[:checked]:bg-cobalt-50">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-cobalt-600" checked={f[k]} onChange={check(k)} /><span className="text-[15px]">{t}</span>
              </label>
            ))}
          </div>
        </Card>
        <Card title="Send to agent">
          <Field label="Agent" htmlFor="agent">
            <Select id="agent" value={f.agentId} onChange={set("agentId")}>{agents.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.online ? "online" : "offline"}</option>)}</Select>
          </Field>
          <p className="mt-2 text-sm text-muted">{allowance.note}</p>
          {err && <div className="mt-4"><Notice tone="fail">{err}</Notice></div>}
          <Button className="mt-4 w-full" onClick={submit} disabled={busy || !vinOk || !f.siteName || !f.authorised}><Send size={18} aria-hidden /> {busy ? "Queuing…" : "Queue the vehicle test"}</Button>
        </Card>
      </div>
    </div>
  );
}
