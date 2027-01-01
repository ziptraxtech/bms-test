import QRCode from "qrcode";
import Link from "next/link";
import type { Report } from "@prisma/client";
import { productOf } from "@/lib/products";
import { activeProtections } from "@/lib/bms/jbd";
import type { Telemetry, TestResult } from "@/lib/bms/types";
import { uniformity } from "@/lib/bms/suite";
import { reportUrl } from "@/lib/ids";
import { CellBars } from "./CellBars";
import { GradeTile, OutcomeBadge, VerdictBadge, fmtDate } from "./ui";
import { ReportActions } from "./ReportActions";
import { FREE_CHECKS } from "@/lib/plans";

interface VehicleFindings {
  agent: { version: string; platform: string }; source: string; interface: string; bitrate: number; listenOnly: boolean | null;
  startedAt: string; durationS: number; frames: number; protocol: string; ecuCount: number; nonDiagIds: number; busLoadPct: number;
  powertrainVisible: string[]; topIds: { id: string; count: number; periodMs: number | null; pgnName?: string; sa?: number }[];
  j1939: { vin: string; componentId: string; conflicts: number[]; dm13Seen: boolean; dm1ActiveDtcs: number; claims: number };
  diag: { sources: string[]; udsWriteServices: string[] };
  active: null | { obdResponders: string[]; obdVin: string; udsVin: Record<string, string>; j1939Vin: string; framesSent: string[] };
  errors: string[];
}

interface PlantFindings {
  agent: { version: string; platform: string }; source: string; interface: string; startedAt: string; durationS: number; packets: number; sentPackets: number;
  capacityMw: number; plantType: string; hosts: { ip: string; public: boolean; roles: string[] }[];
  flows: { src: string; dst: string; proto: string; dport: number; packets: number }[];
  commands: { proto: string; src: string; dst: string; kind: string; code: string; count: number }[]; errors: string[];
}

interface CrossCheckFindings {
  ocppSamples: number; zeflashSamples: number; overlapMin: number; skewS: number; energyOcppWh: number | null; energyZeflashWh: number | null;
  diffs: Partial<Record<"energy" | "power" | "voltage" | "current", number>>; rollbacks: number; maxGapS: number;
}

interface SiteFindings {
  agent: { version: string; platform: string }; scope: string; startedAt: string; finishedAt: string;
  wifi: { ssid: string; security: string }[]; ble: { name: string }[];
  hosts: { ip: string; isTarget: boolean; ports: string[]; modbus: string | null; mqttAnonymous: boolean }[];
  errors: string[];
}

export async function ReportSheet({ report, history, publicView = false, limited = false, unlockPrice = "" }: {
  report: Report;
  history: { id: string; verdict: Report["verdict"]; createdAt: Date }[];
  publicView?: boolean;
  /** A free test that hasn't been unlocked: verdict plus the wireless checks (FREE_CHECKS); the rest are locked. */
  limited?: boolean;
  unlockPrice?: string;
}) {
  const url = reportUrl(report.id);
  const qr = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b0d12", light: "#ffffff" } });
  const tests = report.tests as unknown as TestResult[];
  const product = productOf(report.productType);
  const isBms = product.id === "bms";
  const t = isBms ? (report.telemetry as unknown as Telemetry | null) : null;
  const details = isBms ? null : (report.telemetry as unknown as (SiteFindings & { kind?: string }) | null);
  const veh = details?.kind === "vehicle" ? (details as unknown as VehicleFindings) : null;
  const plant = details?.kind === "plant" ? (details as unknown as PlantFindings) : null;
  const xc = details?.kind === "crosscheck" ? (details as unknown as CrossCheckFindings) : null;
  const site = details?.kind ? null : details;
  const u = uniformity(t?.cells);
  const fails = tests.filter((x) => x.outcome === "fail").length;
  const warns = tests.filter((x) => x.outcome === "warn").length;
  const prot = t ? activeProtections(t.protectionBits) : [];

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white">
      <header className="flex flex-wrap items-start justify-between gap-3 bg-cobalt-600 px-6 py-5 text-white">
        <div>
          <p className="font-display text-xl font-bold">{isBms ? "Wireless BMS fitness report" : `${product.short} security report`}</p>
          <p className="text-sm text-cobalt-100">ZipsureAI CyberSafe · {report.id} · {fmtDate(report.createdAt)}</p>
        </div>
        <p className="text-sm text-cobalt-100">{isBms ? (report.category === "S" ? "Stationary storage · consumer IoT baseline (EN 303 645 / TEC 31318)" : `AIS-156 Cl. 6.12 pre-compliance · Category ${report.category}`) : product.standard}</p>
      </header>

      <div className="space-y-8 p-6">
        {report.simulated && <p className="rounded-lg bg-fail-bg px-4 py-2 text-sm font-semibold text-fail">SIMULATED {isBms ? "pack. This is not a test of a real BMS." : "site. This is not a test of real equipment."}</p>}

        <section className="grid gap-6 md:grid-cols-[minmax(0,1fr)_200px]">
          <div>
            <div className="flex flex-wrap items-center gap-4">
              <GradeTile grade={report.grade} size={72} />
              <div>
                <VerdictBadge verdict={report.verdict} size="lg" />
                <p className="mt-1 text-sm text-muted">{fails} {fails === 1 ? "fail" : "fails"} · {warns} {warns === 1 ? "warning" : "warnings"} · security grade {report.grade}</p>
              </div>
            </div>
            <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[15px]">
              <dt className="text-muted">{isBms && !report.bpan ? "Pack serial" : product.assetLabel}</dt>
              <dd className="font-mono font-semibold">{publicView || !isBms || !report.bpan ? report.assetId : <Link className="text-cobalt-600 hover:underline" href={`/packs/${report.bpan}`}>{report.bpan}</Link>}</dd>
              {report.siteName && <><dt className="text-muted">Site</dt><dd>{report.siteName}</dd></>}
              <dt className="text-muted">OEM</dt><dd>{report.oem || "—"}</dd>
              <dt className="text-muted">{isBms ? "BMS" : "Model"}</dt><dd>{report.bmsModel || "—"}{report.deviceName && ` · “${report.deviceName}”`}</dd>
              <dt className="text-muted">Tester</dt><dd>{report.tester || "—"}</dd>
              {t && <><dt className="text-muted">Pack</dt><dd className="tabular-nums">{t.packVoltage} V · {t.current} A · SoC {t.soc ?? "—"}% · {t.cycles} cycles{t.manufactureDate ? ` · BMS date ${t.manufactureDate}` : ""}</dd></>}
              <dt className="text-muted">Signature</dt><dd className="break-all font-mono text-[13px]">Ed25519 · key {report.keyId} · SHA-256 {report.sha256.slice(0, 24)}…</dd>
            </dl>
          </div>
          <div className="text-center">
            {limited ? (
              <div className="mx-auto grid h-44 w-44 place-items-center rounded-lg border border-dashed border-line bg-surface p-3 text-[13px] text-muted">QR record appears when the full report is unlocked</div>
            ) : <>
              <div className="mx-auto w-44 rounded-lg border border-line bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
              <p className="mt-2 text-[13px] text-muted">Scan to open this record</p>
            </>}
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Test results</h2>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {tests.map((x) => {
              const def = product.tests.find((d) => d.id === x.id);
              const locked = limited && !(FREE_CHECKS[report.productType] ?? []).includes(x.id);
              return (
                <li key={x.id} className={`grid grid-cols-[2.75rem_minmax(0,1fr)_auto] gap-3 px-4 py-3 ${locked ? "bg-surface" : ""}`}>
                  <span className="font-display font-semibold text-muted">C{x.id}</span>
                  <span>
                    <span className="block font-medium">{def?.title}{def?.safetyCritical && <span className="ml-1.5 text-xs font-semibold text-fail">safety-critical</span>}</span>
                    <span className="block text-[13px] text-muted">{locked ? "Result included in the full report." : x.note}</span>
                  </span>
                  {locked ? <span className="self-start rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold text-muted">Locked</span> : <OutcomeBadge outcome={x.outcome} />}
                </li>
              );
            })}
          </ul>
        </section>

        {!limited && veh && (
          <section>
            <h2 className="mb-1 text-lg font-semibold">Bus findings</h2>
            <p className="mb-3 text-[15px] text-muted">
              {veh.source === "file" ? "Imported capture" : `Live capture on ${veh.interface}`}, {veh.listenOnly ? "listen-only" : "listen-only not confirmed"},
              {" "}{veh.frames} frames over {veh.durationS} s at {veh.bitrate / 1000} kbit/s ({veh.protocol === "j1939" ? "SAE J1939" : veh.protocol === "mixed" ? "mixed 11/29-bit" : "11-bit CAN"}).
              {" "}{veh.ecuCount} ECU(s), estimated bus load {veh.busLoadPct}%. Agent {veh.agent.version}.
            </p>
            <dl className="mb-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[14px]">
              {(veh.j1939.vin || veh.active?.obdVin || veh.active?.j1939Vin) && <><dt className="text-muted">VIN on bus</dt><dd className="font-mono">{veh.j1939.vin || veh.active?.obdVin || veh.active?.j1939Vin}</dd></>}
              {veh.j1939.componentId && <><dt className="text-muted">Component ID</dt><dd>{veh.j1939.componentId}</dd></>}
              {veh.powertrainVisible.length > 0 && <><dt className="text-muted">Drivetrain traffic</dt><dd>{veh.powertrainVisible.join(", ")}</dd></>}
              {veh.j1939.dm1ActiveDtcs > 0 && <><dt className="text-muted">Active fault codes</dt><dd>{veh.j1939.dm1ActiveDtcs} (DM1)</dd></>}
              {veh.active && <><dt className="text-muted">On-site reads</dt><dd className="font-mono text-[13px]">{veh.active.framesSent.join(", ") || "none sent"}</dd></>}
            </dl>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[520px] text-[14px]">
                <thead className="bg-surface text-left text-[13px] text-muted"><tr><th className="px-4 py-2 font-medium">CAN ID</th><th className="px-4 py-2 font-medium">Message</th><th className="px-4 py-2 text-right font-medium">Frames</th><th className="px-4 py-2 text-right font-medium">Period</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {veh.topIds.map((t) => (
                    <tr key={t.id}><td className="px-4 py-2 font-mono text-[13px]">{t.id}</td><td className="px-4 py-2">{t.pgnName || (t.sa !== undefined ? `PGN from SA ${t.sa}` : "—")}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{t.count}</td><td className="px-4 py-2 text-right tabular-nums">{t.periodMs ? `${t.periodMs} ms` : "—"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            {veh.errors.length > 0 && <p className="mt-2 text-sm text-warn">Agent notes: {veh.errors.join("; ")}</p>}
          </section>
        )}

        {!limited && plant && (
          <section>
            <h2 className="mb-1 text-lg font-semibold">Plant traffic</h2>
            <p className="mb-3 text-[15px] text-muted">
              {plant.source === "file" ? "Capture file" : `Listening on ${plant.interface}`}: {plant.packets.toLocaleString("en-IN")} packets over {Math.round(plant.durationS)} s,
              {" "}{plant.sentPackets === 0 ? "nothing transmitted" : `${plant.sentPackets} packets sent`}. {plant.hosts.length} devices seen; {plant.capacityMw} MW {plant.plantType}. Agent {plant.agent.version}.
            </p>
            {plant.commands.length > 0 && (
              <div className="mb-3 overflow-x-auto rounded-xl border border-line">
                <table className="w-full min-w-[520px] text-[14px]">
                  <thead className="bg-surface text-left text-[13px] text-muted"><tr><th className="px-4 py-2 font-medium">Command</th><th className="px-4 py-2 font-medium">From → to</th><th className="px-4 py-2 text-right font-medium">Count</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {plant.commands.map((c, k) => <tr key={k}><td className="px-4 py-2">{c.proto} · {c.kind} · {c.code}</td><td className="px-4 py-2 font-mono text-[13px]">{c.src} → {c.dst}</td><td className="px-4 py-2 text-right tabular-nums">{c.count}</td></tr>)}
                  </tbody>
                </table>
              </div>
            )}
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[520px] text-[14px]">
                <thead className="bg-surface text-left text-[13px] text-muted"><tr><th className="px-4 py-2 font-medium">Protocol</th><th className="px-4 py-2 font-medium">Conversation</th><th className="px-4 py-2 text-right font-medium">Packets</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {plant.flows.map((f, k) => <tr key={k}><td className="px-4 py-2">{f.proto}</td><td className="px-4 py-2 font-mono text-[13px]">{f.src} → {f.dst}:{f.dport}</td><td className="px-4 py-2 text-right tabular-nums">{f.packets}</td></tr>)}
                </tbody>
              </table>
            </div>
            {plant.errors.length > 0 && <p className="mt-2 text-sm text-warn">Agent notes: {plant.errors.join("; ")}</p>}
          </section>
        )}

        {!limited && xc && (
          <section>
            <h2 className="mb-1 text-lg font-semibold">Channel comparison</h2>
            <p className="mb-3 text-[15px] text-muted">{xc.ocppSamples} charger readings (OCPP) and {xc.zeflashSamples} Zeflash readings, overlapping for {xc.overlapMin} min; start times {xc.skewS} s apart.</p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[15px]">
              {xc.energyOcppWh !== null && <><dt className="text-muted">Energy</dt><dd className="tabular-nums">CMS {(xc.energyOcppWh / 1000).toFixed(2)} kWh · Zeflash {((xc.energyZeflashWh ?? 0) / 1000).toFixed(2)} kWh</dd></>}
              {(["energy", "power", "voltage", "current"] as const).filter((k) => xc.diffs[k] !== undefined).map((k) => (
                <span key={k} className="contents"><dt className="text-muted capitalize">{k} difference</dt><dd className="tabular-nums">{((xc.diffs[k] ?? 0) * 100).toFixed(1)}%</dd></span>
              ))}
              <dt className="text-muted">Register rollbacks</dt><dd>{xc.rollbacks}</dd>
              <dt className="text-muted">Longest silence</dt><dd>{xc.maxGapS} s</dd>
            </dl>
          </section>
        )}

        {!limited && site && (
          <section>
            <h2 className="mb-1 text-lg font-semibold">Site findings</h2>
            <p className="mb-3 text-[15px] text-muted">
              Scanned <span className="font-mono text-[13px]">{site.scope}</span> on {fmtDate(site.startedAt)} with agent {site.agent.version} ({site.agent.platform}).
              {" "}{site.wifi.length} Wi-Fi network(s) and {site.ble.length} Bluetooth device(s) seen. Read-only probes; no passwords tried.
            </p>
            {site.hosts.length ? (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full min-w-[560px] text-[14px]">
                  <thead className="bg-surface text-left text-[13px] text-muted"><tr><th className="px-4 py-2 font-medium">Device</th><th className="px-4 py-2 font-medium">Open services</th><th className="px-4 py-2 font-medium">Notes</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {site.hosts.map((h) => (
                      <tr key={h.ip}>
                        <td className="px-4 py-2 font-mono text-[13px]">{h.ip}{h.isTarget && <span className="ml-2 rounded bg-cobalt-50 px-1.5 py-0.5 font-sans text-xs font-semibold text-cobalt-600">asset</span>}</td>
                        <td className="px-4 py-2 font-mono text-[13px]">{h.ports.join(", ")}</td>
                        <td className="px-4 py-2 text-[13px]">{[h.modbus && `Modbus ${h.modbus}`, h.mqttAnonymous && "MQTT anonymous"].filter(Boolean).join(" · ") || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-[15px] text-muted">No device answered in the scan scope.</p>}
            {site.errors.length > 0 && <p className="mt-2 text-sm text-warn">Agent notes: {site.errors.join("; ")}</p>}
          </section>
        )}

        {!limited && isBms && <section>
          <h2 className="mb-1 text-lg font-semibold">Pack health</h2>
          {t?.cells?.length ? (
            <>
              <p className="mb-4 text-[15px] text-muted">
                Uniformity <strong className="text-ink">{report.uniformity}/100 · {u.label}</strong> across {t.cells.length} cells and {t.temps.length} sensors ({t.temps.join(", ")} °C).
                Red cells sit more than 15 mV from the median. These thresholds are starting points, not validated limits: confirm a “Likely mixed” result with a workshop capacity test.
              </p>
              <CellBars cells={t.cells} outliers={u.outliers} />
              {prot.length > 0 && <p className="mt-3 text-sm text-warn">Active protections reported by the BMS: {prot.join(", ")}</p>}
            </>
          ) : (
            <p className="text-[15px] text-muted">No cell data: the BMS gave no battery data to the unauthorised app.</p>
          )}
        </section>}

        <section>
          <h2 className="mb-1 text-lg font-semibold">{isBms ? "Battery Aadhaar record" : "Asset history"}</h2>
          <p className="text-[15px] text-muted">
            {history.length ? <>Earlier Zipsure reports for this {isBms ? "BPAN" : "asset"}: {history.map((h, i) => (
              <span key={h.id}>{i > 0 && ", "}<Link className="text-cobalt-600 hover:underline" href={publicView ? `/r/${h.id}` : `/reports/${h.id}`}>{h.id}</Link> ({h.verdict}, {new Date(h.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })})</span>
            ))}.</> : `This is the first Zipsure report for this ${isBms ? "BPAN" : "asset"}.`}
          </p>
        </section>

        <p className="rounded-r-lg border-l-4 border-fail bg-fail-bg/50 px-4 py-3 text-[13px]">
          {isBms ? <>Pre-compliance screening by Zipsure AI. Not a type-approval certificate, and not an entry in the government Battery Pack Aadhaar registry.
          AIS-156 physical tests (vibration, thermal shock, crush, short circuit, overcharge, immersion, thermal propagation and others) need an authorised test agency.</>
          : veh ? <>Field assessment by Zipsure AI from one CAN capture point, using ISO 11898, SAE J1939, ISO 15765-4 / SAE J1979 and ISO 14229.
          Not a type approval or a UN R155 / AIS-189 certification. The capture was passive; any on-site reads were whitelisted read-only requests, and nothing was written to an ECU.</>
          : <>On-site screening by Zipsure AI, from one network position at one point in time. Not a certification, a penetration test or a CEA cyber audit.
          No passwords were tried and nothing was written to any device; a pass means nothing was found from where the agent stood.</>}
        </p>

        {limited ? (
          <div className="no-print rounded-xl border border-cobalt-200 bg-cobalt-50 p-5">
            <p className="font-display text-lg font-semibold">Free wireless test: limited results</p>
            <p className="mt-1 text-[15px]">The verdict covers every check; this free report shows the wireless checks. Unlock the full report for {unlockPrice}: results for every check, the measured data, the signed report file,
              a public QR record you can share with a buyer, insurer or service centre, and the standards-mapped audit report with fixes.</p>
            <Link href={`/reports/${report.id}/audit`} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-cobalt-600 px-4 font-semibold text-white hover:bg-cobalt-700">Unlock for {unlockPrice}</Link>
          </div>
        ) : <ReportActions id={report.id} url={url} />}
      </div>
    </article>
  );
}
