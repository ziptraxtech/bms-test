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

interface SiteFindings {
  agent: { version: string; platform: string }; scope: string; startedAt: string; finishedAt: string;
  wifi: { ssid: string; security: string }[]; ble: { name: string }[];
  hosts: { ip: string; isTarget: boolean; ports: string[]; modbus: string | null; mqttAnonymous: boolean }[];
  errors: string[];
}

export async function ReportSheet({ report, history, publicView = false }: {
  report: Report;
  history: { id: string; verdict: Report["verdict"]; createdAt: Date }[];
  publicView?: boolean;
}) {
  const url = reportUrl(report.id);
  const qr = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b0d12", light: "#ffffff" } });
  const tests = report.tests as unknown as TestResult[];
  const product = productOf(report.productType);
  const isBms = product.id === "bms";
  const t = isBms ? (report.telemetry as unknown as Telemetry | null) : null;
  const site = isBms ? null : (report.telemetry as unknown as SiteFindings | null);
  const u = uniformity(t?.cells);
  const fails = tests.filter((x) => x.outcome === "fail").length;
  const warns = tests.filter((x) => x.outcome === "warn").length;
  const prot = t ? activeProtections(t.protectionBits) : [];

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white">
      <header className="flex flex-wrap items-start justify-between gap-3 bg-cobalt-600 px-6 py-5 text-white">
        <div>
          <p className="font-display text-xl font-bold">{isBms ? "Wireless BMS fitness report" : `${product.short} security report`}</p>
          <p className="text-sm text-cobalt-100">Zipsure AI · {report.id} · {fmtDate(report.createdAt)}</p>
        </div>
        <p className="text-sm text-cobalt-100">{isBms ? `AIS-156 Cl. 6.12 pre-compliance · Category ${report.category}` : product.standard}</p>
      </header>

      <div className="space-y-8 p-6">
        {report.simulated && <p className="rounded-lg bg-fail-bg px-4 py-2 text-sm font-semibold text-fail">SIMULATED {isBms ? "pack. This is not a test of a real BMS." : "site. This is not a test of real equipment."}</p>}

        <section className="grid gap-6 md:grid-cols-[minmax(0,1fr)_200px]">
          <div>
            <div className="flex flex-wrap items-center gap-4">
              <GradeTile grade={report.grade} size={72} />
              <div>
                <VerdictBadge verdict={report.verdict} size="lg" />
                <p className="mt-1 text-sm text-muted">{fails} fail · {warns} warning · security grade {report.grade}</p>
              </div>
            </div>
            <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[15px]">
              <dt className="text-muted">{product.assetLabel}</dt>
              <dd className="font-mono font-semibold">{publicView || !isBms ? report.assetId : <Link className="text-cobalt-600 hover:underline" href={`/packs/${report.bpan}`}>{report.bpan}</Link>}</dd>
              {report.siteName && <><dt className="text-muted">Site</dt><dd>{report.siteName}</dd></>}
              <dt className="text-muted">OEM</dt><dd>{report.oem || "—"}</dd>
              <dt className="text-muted">{isBms ? "BMS" : "Model"}</dt><dd>{report.bmsModel || "—"}{report.deviceName && ` · “${report.deviceName}”`}</dd>
              <dt className="text-muted">Tester</dt><dd>{report.tester || "—"}</dd>
              {t && <><dt className="text-muted">Pack</dt><dd className="tabular-nums">{t.packVoltage} V · {t.current} A · SoC {t.soc ?? "—"}% · {t.cycles} cycles{t.manufactureDate ? ` · BMS date ${t.manufactureDate}` : ""}</dd></>}
              <dt className="text-muted">Signature</dt><dd className="break-all font-mono text-[13px]">Ed25519 · key {report.keyId} · SHA-256 {report.sha256.slice(0, 24)}…</dd>
            </dl>
          </div>
          <div className="text-center">
            <div className="mx-auto w-44 rounded-lg border border-line bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="mt-2 text-[13px] text-muted">Scan to open this record</p>
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Test results</h2>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {tests.map((x) => {
              const def = product.tests.find((d) => d.id === x.id);
              return (
                <li key={x.id} className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] gap-3 px-4 py-3">
                  <span className="font-display font-semibold text-muted">C{x.id}</span>
                  <span>
                    <span className="block font-medium">{def?.title}{def?.safetyCritical && <span className="ml-1.5 text-xs font-semibold text-fail">safety-critical</span>}</span>
                    <span className="block text-[13px] text-muted">{x.note}</span>
                  </span>
                  <OutcomeBadge outcome={x.outcome} />
                </li>
              );
            })}
          </ul>
        </section>

        {site && (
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

        {isBms && <section>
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
              <span key={h.id}>{i > 0 && ", "}<Link className="text-cobalt-600 hover:underline" href={publicView ? `/r/${h.id}` : `/reports/${h.id}`}>{h.id}</Link> ({h.verdict}, {new Date(h.createdAt).toLocaleDateString("en-IN")})</span>
            ))}.</> : `This is the first Zipsure report for this ${isBms ? "BPAN" : "asset"}.`}
          </p>
        </section>

        <p className="rounded-r-lg border-l-4 border-fail bg-fail-bg/50 px-4 py-3 text-[13px]">
          {isBms ? <>Pre-compliance screening by Zipsure AI. Not a type-approval certificate, and not an entry in the government Battery Pack Aadhaar registry.
          AIS-156 physical tests (vibration, thermal shock, crush, short circuit, overcharge, immersion, thermal propagation and others) need an authorised test agency.</>
          : <>On-site screening by Zipsure AI, from one network position at one point in time. Not a certification, a penetration test or a CEA cyber audit.
          No passwords were tried and nothing was written to any device; a pass means nothing was found from where the agent stood.</>}
        </p>

        <ReportActions id={report.id} url={url} />
      </div>
    </article>
  );
}
