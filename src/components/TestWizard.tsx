"use client";
import { withBase } from "@/lib/paths";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bluetooth, Check, ChevronLeft, ChevronRight, FlaskConical, Play, ShieldAlert } from "lucide-react";
import { Button, Card, Field, GradeTile, Input, Notice, OutcomeBadge, Select, Textarea, VerdictBadge, cx } from "./ui";
import { QrScanner } from "./QrScanner";
import { CellBars } from "./CellBars";
import { TESTS, evaluate } from "@/lib/bms/suite";
import { SIM_PROFILES, simObservations } from "@/lib/bms/simulator";
import { bluetoothSupported, runBleSession } from "@/lib/bms/ble";
import { BPAN_RE, bpanFromQr, normaliseBpan } from "@/lib/ids";
import type { Category, Disclosure, Observations } from "@/lib/bms/types";

const STEPS = ["Pack", "Authorization", "Connect & run", "Review & issue"];
const emptyDisclosure: Disclosure = { chipset: "", profiles: "", services: "", pairingMethod: "", commands: "" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function TestWizard({ allowance }: { allowance: { canRun: boolean; note: string } }) {
  const router = useRouter();
  const [step, setStep] = useState(0);

  // Step 1
  const [bpan, setBpan] = useState("");
  const [category, setCategory] = useState<Category>("L");
  const [oem, setOem] = useState("");
  const [bmsModel, setBmsModel] = useState("");
  const [tester, setTester] = useState("");
  const [qrNote, setQrNote] = useState("");
  // Step 2
  const [authorised, setAuthorised] = useState(false);
  const [defaultConfig, setDefaultConfig] = useState(false);
  const [freshDevice, setFreshDevice] = useState(false);
  const [disclosure, setDisclosure] = useState<Disclosure>(emptyDisclosure);
  // Step 3
  const [source, setSource] = useState<string>("sim:open");
  const [running, setRunning] = useState(false);
  const [current, setCurrent] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [obs, setObs] = useState<Observations | null>(null);
  const [runError, setRunError] = useState("");
  const [askPair, setAskPair] = useState(false);
  const pairResolve = useRef<((v: boolean) => void) | null>(null);
  // Step 4
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState("");

  const stationary = category === "S";
  const bpanOk = BPAN_RE.test(normaliseBpan(bpan)) || (stationary && /^[A-Z0-9._/]{4,32}$/.test(normaliseBpan(bpan)));
  const live = source === "ble";
  const evaluation = useMemo(() => (obs ? evaluate(obs) : null), [obs]);
  const results = Object.fromEntries((evaluation?.results ?? []).map((r) => [r.id, r]));
  const canStep = [bpanOk, authorised && (!live || freshDevice), !!obs, true];

  const addLog = (l: string) => setLog((x) => [...x, l]);

  async function run() {
    setRunError(""); setObs(null); setLog([]); setRunning(true);
    try {
      if (live) {
        if (!allowance.canRun) throw new Error(allowance.note);
        const o = await runBleSession({
          log: addLog,
          step: setCurrent,
          askPairingPrompt: () => new Promise<boolean>((res) => { pairResolve.current = res; setAskPair(true); }),
        }, { defaultConfig, disclosure });
        setObs(o);
      } else {
        const p = SIM_PROFILES.find((x) => `sim:${x.id}` === source)!;
        addLog(`Simulator: "${p.deviceName}" advertising`);
        for (const t of TESTS) { setCurrent(t.id); await sleep(260); }
        setObs(simObservations(p, { defaultConfig, disclosure }));
        addLog("Simulated session complete");
      }
    } catch (e) {
      const err = e as Error;
      setRunError(err.name === "NotFoundError" ? "No device was chosen." : err.message || "Connection failed.");
    } finally {
      setRunning(false); setCurrent(null); setAskPair(false);
    }
  }

  function answerPair(v: boolean) {
    setAskPair(false);
    pairResolve.current?.(v);
    pairResolve.current = null;
  }

  async function issue() {
    if (!obs) return;
    setIssuing(true); setIssueError("");
    const res = await fetch(withBase("/api/reports"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bpan, category, oem, bmsModel, tester, authorised, observations: obs }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { setIssuing(false); setIssueError(body.error || "The report could not be issued."); return; }
    router.push(`/reports/${body.id}?issued=1`);
    router.refresh();
  }

  const disc = (k: keyof Disclosure) => ({ value: disclosure[k], onChange: (e: { target: { value: string } }) => setDisclosure({ ...disclosure, [k]: e.target.value }) });

  return (
    <div className="space-y-6">
      {/* Stepper */}
      <ol className="grid grid-cols-4 gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" disabled={i > step && !canStep.slice(0, i).every(Boolean)} onClick={() => i <= step && setStep(i)}
              className={cx("w-full border-t-4 pt-2 text-left text-sm font-medium", i < step ? "border-cobalt-600 text-cobalt-600" : i === step ? "border-cobalt-600 text-ink" : "border-line text-muted")}>
              <span className="block text-xs">Step {i + 1}</span><span className="hidden sm:block">{s}</span>
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card title="Which pack are you testing?">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <Field label={stationary ? "BPAN or pack serial" : "Battery Pack Aadhaar Number (BPAN)"} htmlFor="bpan"
                hint={stationary ? "The BPAN if the pack has one, otherwise the serial on its label" : "21 letters or digits, printed on the pack label and in its QR code"}
                error={bpan && !bpanOk ? (stationary ? "Enter the 21-character BPAN or a 4–32 character serial." : "A BPAN has exactly 21 letters or digits.") : undefined}>
                <Input id="bpan" value={bpan} onChange={(e) => setBpan(e.target.value.toUpperCase())} maxLength={25} autoComplete="off" className="font-mono tracking-wider" placeholder="IN0ZB24L1EV0000012345" />
              </Field>
              <QrScanner label="Scan pack QR" onResult={(t) => { const b = bpanFromQr(t); if (b) { setBpan(b); setQrNote(`BPAN read from QR: ${b}`); } else setQrNote(`QR read, but it holds no 21-character BPAN: ${t.slice(0, 60)}`); }} />
              {qrNote && <p className="text-[13px] text-muted">{qrNote}</p>}
            </div>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Pack use" htmlFor="cat">
                  <Select id="cat" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                    <option value="L">L · 2W / 3W</option><option value="M">M · car or e-bus</option><option value="N">N · goods, e-truck</option><option value="S">Home storage or inverter-UPS</option>
                  </Select>
                </Field>
                <Field label="Tester / lab" htmlFor="tester"><Input id="tester" value={tester} onChange={(e) => setTester(e.target.value)} placeholder="Defaults to your name" /></Field>
              </div>
              <Field label="OEM / pack maker" htmlFor="oem"><Input id="oem" value={oem} onChange={(e) => setOem(e.target.value)} /></Field>
              <Field label="BMS model" htmlFor="model" hint="Filled from the BMS when it reports one"><Input id="model" value={bmsModel} onChange={(e) => setBmsModel(e.target.value)} /></Field>
              {(category === "M" || category === "N") && <Notice tone="warn">Clause 6.12 is written for L-category vehicles. For e-bus, car and e-truck packs the report is per-pack evidence for the fleet: treat it as a wireless-security screening.</Notice>}
              {stationary && <Notice tone="warn">Home storage and inverter-UPS batteries are assessed against the consumer IoT baseline (ETSI EN 303 645 / TEC 31318), not AIS-156. If the battery also has a Wi-Fi module, test that with the connected-device test.</Notice>}
            </div>
          </div>
        </Card>
      )}

      {step === 1 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Authorization and test conditions">
            <div className="space-y-4">
              {[
                [authorised, setAuthorised, "I have the pack owner's or manufacturer's written authorization to test this BMS."],
                [defaultConfig, setDefaultConfig, "The pack is in its as-delivered configuration, with no test-only hardening."],
                [freshDevice, setFreshDevice, "This phone or PC has never been paired with this BMS, so it acts as the unauthorised app."],
              ].map(([v, set, text], i) => (
                <label key={i} className="flex cursor-pointer gap-3 rounded-lg border border-line p-3 has-[:checked]:border-cobalt-500 has-[:checked]:bg-cobalt-50">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-cobalt-600" checked={v as boolean} onChange={(e) => (set as (b: boolean) => void)(e.target.checked)} />
                  <span className="text-[15px]">{text as string}</span>
                </label>
              ))}
              <Notice>The authorization box is required. The other two are recorded in the report (checks C9 and the C2 setup); leave them unticked if they are not true.</Notice>
            </div>
          </Card>
          <Card title="Manufacturer disclosure" action={<span className="text-sm text-muted">Check C10</span>}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="BLE chipset" htmlFor="d1"><Input id="d1" {...disc("chipset")} placeholder="e.g. nRF52832" /></Field>
                <Field label="Bluetooth profiles" htmlFor="d2"><Input id="d2" {...disc("profiles")} placeholder="BLE, Classic SPP…" /></Field>
              </div>
              <Field label="Exposed services / characteristics" htmlFor="d3"><Input id="d3" {...disc("services")} placeholder="FF00 / FF01 / FF02" /></Field>
              <Field label="Intended pairing method" htmlFor="d4"><Input id="d4" {...disc("pairingMethod")} placeholder="LE Secure Connections, passkey" /></Field>
              <Field label="Commands and functions on the interface" htmlFor="d5" hint="Mention any balancing or fault-reset commands: they drive check C6.">
                <Textarea id="d5" {...disc("commands")} />
              </Field>
            </div>
          </Card>
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Card title="Connection">
            <fieldset className="space-y-2" disabled={running}>
              <legend className="sr-only">Connection source</legend>
              <SourceOption value="ble" current={source} onChange={setSource} icon={<Bluetooth size={18} />} title="Live BMS over Bluetooth"
                detail={bluetoothSupported() ? allowance.note : "Not supported in this browser. Use Chrome or Edge."} />
              {SIM_PROFILES.map((p) => (
                <SourceOption key={p.id} value={`sim:${p.id}`} current={source} onChange={setSource} icon={<FlaskConical size={18} />} title={`Simulator · ${p.label}`} detail={`${p.summary} · free`} />
              ))}
            </fieldset>
            {live && !freshDevice && <div className="mt-4"><Notice tone="warn">Go back and confirm this device has never paired with the BMS.</Notice></div>}
            <Button className="mt-5 w-full" onClick={run} disabled={running || (live && (!freshDevice || !bluetoothSupported()))}>
              <Play size={18} aria-hidden /> {running ? "Testing…" : obs ? "Run again" : "Connect and run tests"}
            </Button>
            {runError && <div className="mt-4"><Notice tone="fail">{runError}</Notice></div>}
            {log.length > 0 && (
              <pre aria-live="polite" className="mt-4 max-h-44 overflow-auto rounded-lg bg-surface p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">{log.join("\n")}</pre>
            )}
          </Card>
          <Card title="Test suite" action={<span className="text-sm text-muted">{evaluation ? `Done · grade ${evaluation.grade}` : running ? "Running…" : "11 checks"}</span>}>
            <ul className="-my-2 divide-y divide-line">
              {TESTS.map((t) => {
                const r = results[t.id];
                return (
                  <li key={t.id} className={cx("grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-start gap-3 py-3", r && "animate-in")}>
                    <span className="pt-0.5 font-display text-sm font-semibold text-muted">C{t.id}</span>
                    <span>
                      <span className="block font-medium">{t.title}{t.safetyCritical && <ShieldAlert size={14} className="ml-1 inline text-fail" aria-label="safety-critical" />}</span>
                      <span className="block text-[13px] text-muted">{r?.note ?? t.description}</span>
                    </span>
                    {current === t.id ? <OutcomeBadge outcome="run" /> : r ? <OutcomeBadge outcome={r.outcome} /> : <span />}
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      )}

      {step === 3 && evaluation && obs && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Card title="Result preview">
            {obs.simulated && <p className="mb-3 text-sm font-semibold text-fail">Simulated pack: the report will be marked SIMULATED.</p>}
            <div className="flex flex-wrap items-center gap-4">
              <GradeTile grade={evaluation.grade} size={64} />
              <div><VerdictBadge verdict={evaluation.verdict} size="lg" />
                <p className="mt-1 text-sm text-muted">{evaluation.results.filter((r) => r.outcome === "fail").length} fail · {evaluation.results.filter((r) => r.outcome === "warn").length} warning</p></div>
            </div>
            <dl className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[15px]">
              <dt className="text-muted">BPAN</dt><dd className="font-mono">{normaliseBpan(bpan)}</dd>
              <dt className="text-muted">BMS</dt><dd>{bmsModel || obs.telemetry?.hardware || "—"} · “{obs.deviceName}”</dd>
              {obs.telemetry && <><dt className="text-muted">Pack</dt><dd>{obs.telemetry.packVoltage} V · {obs.telemetry.current} A · SoC {obs.telemetry.soc ?? "—"}% · {obs.telemetry.cycles} cycles</dd></>}
              {evaluation.uniformity.score !== null && <><dt className="text-muted">Uniformity</dt><dd>{evaluation.uniformity.score}/100 · {evaluation.uniformity.label} ({evaluation.uniformity.spreadMv} mV spread)</dd></>}
            </dl>
            {obs.telemetry?.cells.length ? <div className="mt-5"><CellBars cells={obs.telemetry.cells} outliers={evaluation.uniformity.outliers} /></div> : null}
          </Card>
          <Card title="Issue the report">
            <p className="text-[15px] text-muted">The server re-checks the observations, grades them, signs a binary report with Zipsure&apos;s Ed25519 key, and stores it against this BPAN. {obs.simulated ? "Simulator runs are free." : allowance.note}</p>
            <div className="mt-4"><Notice tone="warn">A FIT result is a pre-compliance finding, not type approval and not an entry in the government Battery Aadhaar registry.</Notice></div>
            {issueError && <div className="mt-4"><Notice tone="fail">{issueError}</Notice></div>}
            <Button className="mt-5 w-full" onClick={issue} disabled={issuing}><Check size={18} aria-hidden /> {issuing ? "Signing and saving…" : "Issue signed report"}</Button>
          </Card>
        </div>
      )}

      {/* Navigation */}
      <div className="flex justify-between gap-3">
        <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || running}><ChevronLeft size={18} aria-hidden /> Back</Button>
        {step < 3 && <Button onClick={() => setStep((s) => s + 1)} disabled={!canStep[step] || running}>Next <ChevronRight size={18} aria-hidden /></Button>}
      </div>

      {askPair && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" role="dialog" aria-modal="true" aria-labelledby="pairq">
          <div className="animate-in w-full max-w-md rounded-2xl bg-white p-6">
            <h2 id="pairq" className="text-xl font-semibold">Did the device ask for a PIN or passkey?</h2>
            <p className="mt-2 text-[15px] text-muted">Answer for what you saw on this phone while it connected and read data. If a prompt appeared, it should have been cancelled.</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <Button variant="secondary" onClick={() => answerPair(false)}>No, it connected</Button>
              <Button onClick={() => answerPair(true)}>Yes, I cancelled it</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SourceOption({ value, current, onChange, icon, title, detail }: { value: string; current: string; onChange: (v: string) => void; icon: React.ReactNode; title: string; detail: string }) {
  const on = value === current;
  return (
    <label className={cx("flex cursor-pointer items-start gap-3 rounded-lg border p-3", on ? "border-cobalt-500 bg-cobalt-50" : "border-line hover:border-cobalt-200")}>
      <input type="radio" name="source" value={value} checked={on} onChange={() => onChange(value)} className="sr-only" />
      <span className={cx("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md", on ? "bg-cobalt-600 text-white" : "bg-surface text-muted")}>{icon}</span>
      <span><span className="block font-medium">{title}</span><span className="block text-[13px] text-muted">{detail}</span></span>
    </label>
  );
}
