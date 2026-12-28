import Link from "next/link";
import {
  ArrowRight, BadgeCheck, BatteryCharging, Bluetooth, Building2, Bus, Cable, Car, Check, ClipboardList, Eye, Factory,
  EarOff, FileLock2, Fingerprint, KeyRound, Landmark, Lock, QrCode, Radio, Scale, ScanLine, ShieldCheck, Wifi, Wrench, X, Zap,
} from "lucide-react";
import { PRODUCTS } from "@/lib/products";
import { STANDARDS } from "@/lib/standards";
import { ANNUAL_PLANS, AUDIT_PRICE, FREE_CHECKS, PLANS, rupees } from "@/lib/plans";

// Public landing page for zipsureai.com/cybersafe. Server component: no client JS beyond Next's own.

const DEVICES = {
  bms: {
    icon: BatteryCharging, via: Bluetooth, how: "Bluetooth, from your phone or laptop browser",
    blurb: "Can a stranger's phone see your battery, connect to it, read it, or switch charging off? We find out the way an attacker would, without changing anything.",
    looks: ["Discovery and pairing", "Unauthorised data reads", "Charge / discharge commands", "Firmware updates over the air"],
  },
  ev_charger: {
    icon: Cable, via: Wifi, how: "Field agent on the site network",
    blurb: "Commissioning hotspots, admin pages without a login, open Modbus and MQTT, and whether the link to your CMS uses an OCPP security profile.",
    looks: ["Wi-Fi and Bluetooth exposure", "Local web admin", "Modbus TCP and MQTT", "OCPP security profile"],
  },
  bess_ems: {
    icon: Factory, via: Radio, how: "Field agent on the site network",
    blurb: "For storage sites under 50 MW: control protocols visible from IT or guest Wi-Fi, HMI pages, remote-access tools and weak TLS.",
    looks: ["Wireless entry points", "Modbus, DNP3, IEC 104 exposure", "Web HMI and EMS pages", "Remote access tools"],
  },
  charger_crosscheck: {
    icon: Scale, via: Radio, how: "Zeflash sensor vs the charger's OCPP meter values",
    blurb: "Two independent channels: Zeflash measures the session over its own SIM, the charger reports to the CMS. If they disagree, the meter is faulty or tampered.",
    looks: ["Energy billed vs measured", "Power, voltage and current", "Meter register rollbacks", "Missing readings"],
  },
  iot_device: {
    icon: Wifi, via: Wifi, how: "Field agent on the device's network, plus manufacturer evidence",
    blurb: "Solar inverter dongles, smart ACs, appliances, smart meters, gateways and Zeflash itself: default passwords, open setup hotspots, unencrypted control and update signing.",
    looks: ["Setup hotspot and default logins", "Local control without login", "Cloud link and signed updates", "SIM, APN and secure boot"],
  },
  grid_plant: {
    icon: Zap, via: EarOff, how: "Listen-only agent on a mirror port, never transmits",
    blurb: "For 50 MW+ storage and solar plants: who sends commands to the PCS and RTUs, control traffic without IEC 62351, internet paths and remote access, ahead of the CEA regulations.",
    looks: ["Commands from unauthorized sources", "IEC 104, DNP3, Modbus security", "Internet and remote access", "Unknown devices"],
  },
  vehicle_can: {
    icon: Bus, via: ScanLine, how: "Listen-only CAN, at the OBD-II / J1939 port or via a 4G IoT device",
    blurb: "EV cars and e-buses: which ECUs talk, whether diagnostics answer unauthenticated, and if messages carry authentication.",
    looks: ["Bus inventory and load", "Unauthenticated diagnostics", "J1939 address claims and DM1", "Message authentication"],
  },
} as const;

const RISKS = [
  { icon: Bluetooth, title: "A battery that answers anyone", body: "Many 2W and 3W packs ship with a Bluetooth BMS that pairs without a PIN. If it also accepts commands, a nearby phone can cut charging or change protection limits." },
  { icon: Lock, title: "A charger with the door open", body: "Commissioning hotspots left on, admin pages without a login, or an OCPP link without TLS let someone on site read or change how a charger behaves." },
  { icon: Factory, title: "A storage site reachable from guest Wi-Fi", body: "When control protocols are visible from the office or guest network, one weak device becomes a path to the PCS, BMS or EMS." },
];

const STEPS = [
  { icon: QrCode, title: "Identify", body: "Scan the Battery Pack Aadhaar (BPAN) or enter the charger serial, site ID or VIN." },
  { icon: Radio, title: "Connect wirelessly", body: "Bluetooth from the browser, or the CyberSafe field agent on site. You confirm written authorisation first." },
  { icon: ShieldCheck, title: "Test safely", body: "Read-only probes, listen-only CAN. No passwords are tried and nothing is written to the device." },
  { icon: FileLock2, title: "Get a signed report", body: "Verdict A–D, every check explained, a QR record anyone can verify, and a standards-mapped audit with fixes." },
];

const SAFETY = [
  { icon: Eye, title: "Read-only by design", body: "Probes read and observe. Configuration is never saved, firmware never touched." },
  { icon: KeyRound, title: "No password guessing", body: "We check whether a login is required, never try to break one." },
  { icon: ScanLine, title: "Listen-only CAN", body: "The agent refuses to capture unless the interface is in listen-only mode. Active diagnostics need the tester on site and a parked vehicle." },
  { icon: Wifi, title: "Scoped to your site", body: "Private addresses only, at most a /24, never the internet." },
];

const AUDIENCES = [
  { icon: Car, title: "EV owners", body: "Check the battery you ride on, before you buy a used one, or before an insurance claim." },
  { icon: Wrench, title: "Dealers and service centres", body: "A signed fitness record for every pack you sell or repair, linked to its BPAN." },
  { icon: Zap, title: "Charge point operators", body: "On-site checks across your chargers and their CMS link, with a portfolio view." },
  { icon: Building2, title: "BESS and EMS owners", body: "Exposure checks ahead of the CEA cyber security regulations." },
  { icon: Bus, title: "Fleets and e-bus operators", body: "Listen-only CAN assessments for cars and buses, over 4G where a device is fitted." },
  { icon: Landmark, title: "Insurers and financiers", body: "Verify a report from its QR code in seconds, without an account." },
];

const FAQ = [
  { q: "Is this a certification or type approval?", a: "No. CyberSafe is an independent field assessment against the standards listed. Reports say so plainly. They are useful evidence for buyers, insurers and audits, but not a type approval or a CEA audit." },
  { q: "Can a test damage my battery, charger or vehicle?", a: "Tests are read-only: they observe and read, and never save configuration, write firmware or try passwords. The BMS command check only re-sends the state the pack is already in. CAN capture is listen-only." },
  { q: "What do I need to run one?", a: "For a battery BMS, Chrome or Edge on an Android phone or laptop with Bluetooth. For chargers, storage sites and vehicles, the CyberSafe field agent on a laptop or Raspberry Pi at the site." },
  { q: "What does the free test include?", a: "One live wireless test per account, once: a battery BMS over Bluetooth, or a charger or BESS site's Wi-Fi and Bluetooth exposure. You get the overall verdict and the wireless findings. Every other check, the signed file, QR record and audit unlock with the full report." },
  { q: "How does someone check a report is genuine?", a: "Scan its QR code, or upload the report file on the Verify page. The report is signed with ZipsureAI's key; any change to it breaks the signature." },
  { q: "How does this relate to Battery Aadhaar?", a: "Battery reports are stored against the pack's BPAN, so its history follows the battery. CyberSafe is not the government Battery Pack Aadhaar registry itself." },
];

const SCAN = [
  { t: "Discovery by an unauthorised device", o: "warn" },
  { t: "Connection without authorisation", o: "fail" },
  { t: "Live data read without authorisation", o: "fail" },
  { t: "Charge / discharge command", o: "fail" },
  { t: "Firmware over the air", o: "pass" },
  { t: "Data plausibility", o: "pass" },
] as const;

const OUT = {
  pass: "bg-pass-bg text-pass", warn: "bg-warn-bg text-warn", fail: "bg-fail-bg text-fail",
} as const;

function Eyebrow({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return <p className={`font-mono text-xs font-semibold uppercase tracking-[0.18em] ${dark ? "text-signal" : "text-cobalt-600"}`}>{children}</p>;
}

function ScanConsole() {
  return (
    <div className="relative min-w-0 rounded-2xl border border-white/15 bg-[#0a1238]/80 p-4 sm:p-5 shadow-2xl shadow-black/40 backdrop-blur" aria-label="Example of a battery BMS test in progress">
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 items-center gap-2 truncate text-sm text-cobalt-100"><Bluetooth size={16} aria-hidden /> JBD-SP04S034 · BPAN 21MHL…4417</div>
        <span className="flex items-center gap-1.5 rounded-full bg-signal/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-signal"><span className="cs-pulse h-1.5 w-1.5 rounded-full bg-signal" />LIVE</span>
      </div>
      <div className="mt-5 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-4 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-5">
        <div className="relative aspect-square self-start overflow-hidden rounded-full border border-signal/30 bg-[radial-gradient(circle,rgba(124,245,196,0.10)_0%,transparent_70%)]">
          <div className="absolute inset-[18%] rounded-full border border-signal/20" />
          <div className="absolute inset-[36%] rounded-full border border-signal/20" />
          <div className="cs-sweep absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,rgba(124,245,196,0.55),transparent_70deg)]" />
          <span className="absolute left-[62%] top-[30%] h-2 w-2 rounded-full bg-fail shadow-[0_0_12px_#ff6b5e]" />
          <span className="absolute left-[30%] top-[64%] h-1.5 w-1.5 rounded-full bg-signal" />
        </div>
        <ul className="space-y-1.5 text-[13px]">
          {SCAN.map((r, i) => (
            <li key={r.t} className="cs-tick flex items-center justify-between gap-2 rounded-md bg-white/5 px-2.5 py-1.5" style={{ animationDelay: `${0.4 + i * 0.45}s` }}>
              <span className="truncate text-white/90">{r.t}</span>
              <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${OUT[r.o]}`}>{r.o}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="cs-tick mt-5 flex items-center justify-between rounded-xl bg-white p-3 text-ink" style={{ animationDelay: "3.3s" }}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-fail font-display text-xl font-bold text-white">D</span>
          <div className="min-w-0"><p className="text-sm font-semibold">UNFIT · 3 critical findings</p><p className="truncate font-mono text-[11px] text-muted">signed · Ed25519 · ZS7Q4M2K9XHT</p></div>
        </div>
        <QrCode size={34} className="text-ink" aria-hidden />
      </div>
    </div>
  );
}

function SampleReport() {
  const rows = [
    ["C1", "Discovery by an unauthorised device", "warn", "Visible under a factory default name"],
    ["C2", "Connection without authorisation", "fail", "Opens with no PIN or passkey"],
    ["C4", "Configuration and threshold access", "fail", "Factory mode accepted · AIS-156 6.12"],
    ["C7", "Firmware read / write / OTA", "pass", "No DFU service exposed"],
  ] as const;
  return (
    <div className="rounded-2xl border border-line bg-white p-5 text-ink shadow-xl shadow-cobalt-900/10">
      <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="font-mono text-[11px] text-muted">FITNESS REPORT · ZS7Q4M2K9XHT</p>
          <p className="mt-1 font-display text-lg font-semibold">EV battery BMS · 60 V 30 Ah</p>
          <p className="text-sm text-muted">Tested 8 Dec 2026 · Gurgaon</p>
        </div>
        <div className="text-right"><span className="inline-grid h-12 w-12 place-items-center rounded-xl bg-fail font-display text-2xl font-bold text-white">D</span><p className="mt-1 text-xs font-semibold text-fail">UNFIT</p></div>
      </div>
      <ul className="divide-y divide-line">
        {rows.map(([id, t, o, n]) => (
          <li key={id} className="grid grid-cols-[2.25rem_1fr_auto] items-start gap-3 py-2.5 text-sm">
            <span className="font-mono text-muted">{id}</span>
            <span><span className="block font-medium">{t}</span><span className="block text-[13px] text-muted">{n}</span></span>
            <span className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${OUT[o]}`}>{o}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center justify-between rounded-lg bg-surface p-3">
        <p className="text-[13px] text-muted">Severity, standard references and a fix for every finding in the audit report.</p>
        <QrCode size={40} className="shrink-0 text-ink" aria-hidden />
      </div>
    </div>
  );
}

export default function Landing() {
  const marquee = [...STANDARDS, ...STANDARDS];
  return (
    <div className="bg-white">
      {/* ---------- Nav ---------- */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070d2b]/85 text-white backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-cobalt-500 to-cobalt-700 ring-1 ring-white/20"><ShieldCheck size={20} aria-hidden /></span>
            <span className="font-display text-lg font-bold">ZipsureAI <span className="text-signal">CyberSafe</span></span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-cobalt-100 md:flex">
            <a href="#devices" className="hover:text-white">Devices</a>
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#reports" className="hover:text-white">Reports</a>
            <a href="#pricing" className="hover:text-white">Pricing</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/sign-in" className="hidden min-h-10 items-center rounded-lg px-3 text-sm font-medium text-cobalt-100 hover:text-white sm:inline-flex">Sign in</Link>
            <Link href="/sign-up" className="inline-flex min-h-10 items-center rounded-lg bg-signal px-4 text-sm font-bold text-[#06123a] hover:brightness-110">Free test</Link>
          </div>
        </div>
      </header>

      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden bg-[#070d2b] text-white">
        <div className="cs-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        <div className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-cobalt-600/40 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-48 left-10 h-96 w-96 rounded-full bg-signal/10 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-24">
          <div className="min-w-0">
            <Eyebrow dark>Energy device security testing</Eyebrow>
            <h1 className="mt-4 text-[2.6rem] font-bold leading-[1.02] sm:text-6xl">Find the open door <span className="bg-gradient-to-r from-signal to-cobalt-200 bg-clip-text text-transparent">before someone else does.</span></h1>
            <p className="mt-6 max-w-xl text-lg text-cobalt-100">
              ZipsureAI CyberSafe tests EV batteries, chargers, battery storage sites and vehicles over the air, the way an attacker would approach them, and gives you a signed report anyone can verify.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/sign-up" className="group inline-flex min-h-12 items-center gap-2 rounded-xl bg-signal px-5 font-bold text-[#06123a] shadow-lg shadow-signal/20 hover:brightness-110">
                Run your free wireless test <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
              <a href="#reports" className="inline-flex min-h-12 items-center rounded-xl border border-white/25 px-5 font-semibold hover:bg-white/10">See a sample report</a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-cobalt-100">
              {["Read-only probes", "Listen-only CAN", "Signed, verifiable reports"].map((t) => (
                <li key={t} className="flex items-center gap-1.5"><Check size={16} className="text-signal" aria-hidden />{t}</li>
              ))}
            </ul>
          </div>
          <ScanConsole />
        </div>

        {/* Standards marquee */}
        <div className="relative border-t border-white/10 py-4">
          <p className="sr-only">Standards and protocols mapped in every audit: {STANDARDS.map((s) => s.name).join(", ")}.</p>
          <div className="cs-marquee-mask overflow-hidden" aria-hidden>
            <div className="cs-marquee flex w-max gap-10 whitespace-nowrap font-mono text-xs uppercase tracking-wider text-cobalt-200">
              {marquee.map((s, i) => <span key={i} className="flex items-center gap-10">{s.name}<span className="text-signal">◆</span></span>)}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Why ---------- */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <Eyebrow>Why it matters</Eyebrow>
        <h2 className="mt-3 max-w-2xl text-3xl font-bold sm:text-4xl">Every connected energy device is a door. Most are tested for safety, few for who can open them.</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {RISKS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="group rounded-2xl border border-line p-6 transition hover:-translate-y-0.5 hover:border-cobalt-200 hover:shadow-lg hover:shadow-cobalt-900/5">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-fail-bg text-fail"><Icon size={22} aria-hidden /></span>
              <h3 className="mt-5 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Devices ---------- */}
      <section id="devices" className="scroll-mt-20 bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <Eyebrow>What we test</Eyebrow>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Seven tests across batteries, chargers, devices, plants and vehicles. One report format.</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {PRODUCTS.map((p) => {
              const d = DEVICES[p.id];
              const free = p.id in FREE_CHECKS;
              return (
                <article key={p.id} className="flex flex-col rounded-2xl border border-line bg-white p-6">
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid h-12 w-12 place-items-center rounded-xl bg-cobalt-600 text-white"><d.icon size={24} aria-hidden /></span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${free ? "bg-pass-bg text-pass" : "bg-cobalt-50 text-cobalt-700"}`}>{free ? "Free wireless test available" : "Paid test"}</span>
                  </div>
                  <h3 className="mt-5 text-xl font-semibold">{p.label}</h3>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-cobalt-600"><d.via size={15} aria-hidden />{d.how}</p>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted">{d.blurb}</p>
                  <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                    {d.looks.map((l) => <li key={l} className="flex gap-1.5"><Check size={15} className="mt-0.5 shrink-0 text-cobalt-600" aria-hidden />{l}</li>)}
                  </ul>
                  <p className="mt-auto pt-5 font-mono text-xs text-muted">{p.tests.length} checks · {p.tests.filter((t) => t.safetyCritical).length} safety-critical</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- How ---------- */}
      <section id="how" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <Eyebrow>How it works</Eyebrow>
        <h2 className="mt-3 text-3xl font-bold sm:text-4xl">From asset ID to signed report in one visit.</h2>
        <ol className="relative mt-12 grid gap-8 md:grid-cols-4">
          <div className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-cobalt-200 via-cobalt-500 to-signal md:block" aria-hidden />
          {STEPS.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="relative">
              <span className="relative grid h-12 w-12 place-items-center rounded-full bg-cobalt-600 text-white ring-8 ring-white"><Icon size={22} aria-hidden /></span>
              <p className="mt-5 font-mono text-xs text-muted">STEP {i + 1}</p>
              <h3 className="mt-1 text-lg font-semibold">{title}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------- Reports ---------- */}
      <section id="reports" className="scroll-mt-20 relative overflow-hidden bg-[#070d2b] text-white">
        <div className="cs-grid pointer-events-none absolute inset-0 opacity-25" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
          <div className="min-w-0">
            <Eyebrow dark>What you get</Eyebrow>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">A report you can hand to a buyer, an insurer or an auditor.</h2>
            <ul className="mt-8 space-y-5">
              {[
                { icon: BadgeCheck, t: "Verdict and grade", b: "A clean, B warnings only, C fails, D safety-critical fails. FIT, CONDITIONAL or UNFIT at a glance." },
                { icon: Fingerprint, t: "Signed and tamper-evident", b: "Each report is a signed binary file. Change one byte and verification fails." },
                { icon: QrCode, t: "QR record on the asset", b: "Print it on the pack label or charger. Anyone can scan to see the verified result, linked to the BPAN history." },
                { icon: ClipboardList, t: "Standards-mapped audit", b: "Every finding rated Critical to Info, referenced to AIS-156, ETSI EN 303 645, IEC 62443, OCPP, J1939, ISO 14229 and more, with the fix." },
              ].map(({ icon: Icon, t, b }) => (
                <li key={t} className="flex gap-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/10 text-signal"><Icon size={20} aria-hidden /></span>
                  <div><p className="font-semibold">{t}</p><p className="mt-0.5 text-[15px] text-cobalt-100">{b}</p></div>
                </li>
              ))}
            </ul>
            <Link href="/verify" className="mt-8 inline-flex items-center gap-1.5 font-semibold text-signal hover:underline">Verify a report you were given <ArrowRight size={16} aria-hidden /></Link>
          </div>
          <div className="lg:rotate-1"><SampleReport /></div>
        </div>
      </section>

      {/* ---------- Safety ---------- */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <Eyebrow>Safe by design</Eyebrow>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">We test like an attacker. We behave like a guest.</h2>
            <p className="mt-4 text-muted">Every test needs the owner&apos;s written authorisation, recorded before it runs. Reports state they are field assessments, not certifications.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {SAFETY.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border border-line p-5">
                <Icon size={22} className="text-cobalt-600" aria-hidden />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-[15px] text-muted">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Audiences ---------- */}
      <section className="bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <Eyebrow>Who it&apos;s for</Eyebrow>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">From one scooter battery to a fleet of e-buses.</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {AUDIENCES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex gap-4 rounded-2xl bg-white p-5 ring-1 ring-line">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-cobalt-50 text-cobalt-600"><Icon size={20} aria-hidden /></span>
                <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-[15px] text-muted">{body}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Pricing ---------- */}
      <section id="pricing" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <Eyebrow>Pricing</Eyebrow>
        <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Try one test free. Pay for the rest.</h2>
        <p className="mt-2 text-muted">Prices exclude GST. Simulators are always free, so you can see every test before you run one.</p>

        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          <div className="flex flex-col rounded-2xl border border-line p-6">
            <p className="font-semibold">Free wireless test</p>
            <p className="mt-2 font-display text-4xl font-bold">₹0</p>
            <p className="text-sm text-muted">One per account, one time</p>
            <ul className="my-6 flex-1 space-y-2 text-[15px]">
              <li className="flex gap-2"><Check size={18} className="shrink-0 text-pass" aria-hidden />One live test: battery BMS over Bluetooth, or a charger / BESS site&apos;s Wi-Fi and Bluetooth</li>
              <li className="flex gap-2"><Check size={18} className="shrink-0 text-pass" aria-hidden />Overall verdict and the wireless findings</li>
              <li className="flex gap-2 text-muted"><X size={18} className="shrink-0" aria-hidden />Other checks, signed file, QR record and audit</li>
            </ul>
            <Link href="/sign-up" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-ink font-semibold hover:bg-surface">Start free</Link>
          </div>

          <div className="relative flex flex-col rounded-2xl bg-[#070d2b] p-6 text-white ring-2 ring-signal">
            <span className="absolute -top-3 left-6 rounded-full bg-signal px-3 py-0.5 text-xs font-bold text-[#06123a]">After your free test</span>
            <p className="font-semibold">Unlock the full report</p>
            <p className="mt-2 font-display text-4xl font-bold">{rupees(AUDIT_PRICE.individual)}</p>
            <p className="text-sm text-cobalt-100">per report · {rupees(AUDIT_PRICE.business)} for business accounts</p>
            <ul className="my-6 flex-1 space-y-2 text-[15px]">
              {["Results and measured data for every check", "Signed report file and public QR record", "Standards-mapped audit with fixes"].map((f) => (
                <li key={f} className="flex gap-2"><Check size={18} className="shrink-0 text-signal" aria-hidden />{f}</li>
              ))}
            </ul>
            <Link href="/sign-up" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-signal font-bold text-[#06123a] hover:brightness-110">Test, then unlock</Link>
          </div>

          <div className="flex flex-col rounded-2xl border border-line p-6">
            <p className="font-semibold">Credit packs</p>
            <p className="mt-2 font-display text-4xl font-bold">{rupees(PLANS[0].pricePaise)}</p>
            <p className="text-sm text-muted">for {PLANS[0].credits} tests · credits don&apos;t expire</p>
            <ul className="my-6 flex-1 space-y-2 text-[15px]">
              {PLANS.map((p) => <li key={p.id} className="flex gap-2"><Check size={18} className="shrink-0 text-pass" aria-hidden />{p.credits} tests for {rupees(p.pricePaise)}</li>)}
              <li className="flex gap-2"><Check size={18} className="shrink-0 text-pass" aria-hidden />Any device type, incl. vehicle CAN; full report each time</li>
            </ul>
            <Link href="/sign-up" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-ink font-semibold hover:bg-surface">Buy credits</Link>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-cobalt-200 bg-cobalt-50 p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-semibold">Annual plans for businesses</p>
              <p className="mt-1 max-w-2xl text-[15px] text-muted">For fleets, dealers, charge point operators, BESS owners and insurers who report for regulations, insurance and Battery Aadhaar: audits with every test, portfolio audits across all assets and GST invoices.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              {ANNUAL_PLANS.map((p) => (
                <div key={p.id} className="rounded-xl bg-white px-4 py-3 ring-1 ring-line">
                  <p className="text-sm font-semibold">{p.name}</p>
                  <p className="font-display text-xl font-bold">{rupees(p.pricePaise)}<span className="text-sm font-medium text-muted">/yr</span></p>
                  <p className="text-xs text-muted">{p.credits} tests</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="scroll-mt-20 bg-surface">
        <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
          <Eyebrow>Questions</Eyebrow>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Good to know</h2>
          <div className="mt-8 divide-y divide-line rounded-2xl border border-line bg-white">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {f.q}<span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-cobalt-50 text-cobalt-600 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- CTA ---------- */}
      <section className="relative overflow-hidden bg-gradient-to-br from-cobalt-600 to-[#070d2b] text-white">
        <div className="cs-grid pointer-events-none absolute inset-0 opacity-30" aria-hidden />
        <div className="relative mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center">
          <div>
            <h2 className="text-3xl font-bold sm:text-4xl">Is your battery answering strangers?</h2>
            <p className="mt-2 text-cobalt-100">Find out in a few minutes with your free wireless test. No card needed.</p>
          </div>
          <Link href="/sign-up" className="group inline-flex min-h-12 items-center gap-2 rounded-xl bg-signal px-6 font-bold text-[#06123a] hover:brightness-110">
            Run your free test <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </div>
      </section>

      <footer className="bg-[#050a22] text-cobalt-100">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm sm:px-6 md:grid-cols-[1fr_auto]">
          <div className="space-y-2">
            <p className="flex items-center gap-2 font-display font-semibold text-white"><ShieldCheck size={18} aria-hidden /> ZipsureAI CyberSafe</p>
            <p className="max-w-2xl">Results are point-in-time field assessments. They are not type approvals, certifications, CEA cyber audits or entries in the government Battery Pack Aadhaar registry.</p>
            <p>© Zipbolt Innovations Pvt. Ltd., Gurgaon</p>
          </div>
          <nav className="flex gap-5 md:flex-col md:gap-2">
            <Link href="/verify" className="hover:text-white">Verify a report</Link>
            <Link href="/sign-in" className="hover:text-white">Sign in</Link>
            <Link href="/sign-up" className="hover:text-white">Create account</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/refunds" className="hover:text-white">Refunds</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
