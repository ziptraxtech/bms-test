import Link from "next/link";
import { Bluetooth, FileLock2, QrCode, ShieldCheck } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { TESTS } from "@/lib/bms/suite";
import { PLANS, rupees } from "@/lib/plans";

const STEPS = [
  { icon: QrCode, title: "Scan the pack", body: "Read the Battery Aadhaar (BPAN) from the pack's QR label with the phone camera." },
  { icon: Bluetooth, title: "Connect as a stranger", body: "An unpaired phone tries to find, read, reconfigure and command the BMS. Probes never save a change." },
  { icon: ShieldCheck, title: "Grade it", body: "11 checks aligned to AIS-156 Clause 6.12 give a FIT / CONDITIONAL / UNFIT verdict and an A–D security grade." },
  { icon: FileLock2, title: "Issue a signed report", body: "A ZSR2 binary report, signed with Ed25519 and stored against the BPAN. Its QR opens the record for anyone." },
];

export default function Landing() {
  const groups = [...new Set(TESTS.map((t) => t.group))];
  return (
    <div className="bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-cobalt-600 text-white"><ShieldCheck size={20} aria-hidden /></span>
          <span className="font-display text-lg font-bold">Zipsure AI</span>
        </Link>
        <nav className="flex items-center gap-2">
          <Link href="/verify" className="hidden min-h-11 items-center px-3 font-medium text-muted hover:text-ink sm:inline-flex">Verify a report</Link>
          <LinkButton href="/login" variant="ghost">Sign in</LinkButton>
          <LinkButton href="/signup">Start free</LinkButton>
        </nav>
      </header>

      <section className="bg-cobalt-600 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-24">
          <div>
            <p className="mb-4 inline-block rounded-full bg-white/12 px-3 py-1 text-sm text-cobalt-100">AIS-156 Amendment 5 · Clause 6.12 pre-compliance</p>
            <h1 className="text-4xl font-bold leading-[1.05] sm:text-5xl">Test an EV battery&apos;s Bluetooth BMS before an attacker does.</h1>
            <p className="mt-5 max-w-xl text-lg text-cobalt-100">Zipsure AI connects to the BMS from a phone, runs the wireless security checks, and issues a signed fitness report tied to the pack&apos;s Battery Aadhaar.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/signup" variant="secondary">Try the simulator free</LinkButton>
              <LinkButton href="#pricing" className="border-white/40 bg-transparent hover:bg-white/10">See pricing</LinkButton>
            </div>
          </div>
          {/* The picture: a fitness sheet in miniature */}
          <div className="rounded-2xl bg-white p-5 text-ink shadow-2xl shadow-cobalt-900/40">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div><p className="text-sm text-muted">Fitness report · ZS7K2QM9XHPA</p><p className="font-display text-3xl font-bold text-fail">UNFIT</p></div>
              <span className="grid h-14 w-14 place-items-center rounded-xl bg-fail font-display text-3xl font-bold text-white">D</span>
            </div>
            <ul className="divide-y divide-line text-sm">
              {[["Connection without authorization", "Fail"], ["Configuration and threshold access", "Fail"], ["Firmware OTA over wireless", "Fail"], ["Test condition: SoC 40–60%", "Pass"]].map(([t, r]) => (
                <li key={t} className="flex items-center justify-between gap-3 py-2.5">
                  <span>{t}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r === "Fail" ? "bg-fail-bg text-fail" : "bg-pass-bg text-pass"}`}>{r}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Sample report from the simulator (e-rickshaw pack, open BLE).</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold">How a test runs</h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="rounded-xl border border-line p-5">
              <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-lg bg-cobalt-50 text-cobalt-600"><Icon size={20} aria-hidden /></span><span className="text-sm text-muted">Step {i + 1}</span></div>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-[15px] text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-3xl font-bold">The 11 checks</h2>
          <p className="mt-2 max-w-2xl text-muted">Grouped the way Clause 6.12 frames the risk: who can get in, what they can command, and whether firmware is reachable over the air.</p>
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {groups.map((g) => (
              <div key={g} className="rounded-xl border border-line bg-white p-5">
                <h3 className="font-semibold">{g}</h3>
                <ul className="mt-3 space-y-2.5 text-[15px]">
                  {TESTS.filter((t) => t.group === g).map((t) => (
                    <li key={t.id} className="flex gap-3"><span className="w-8 shrink-0 font-display font-semibold text-muted">C{t.id}</span><span>{t.title}{t.safetyCritical && <span className="ml-1.5 text-xs font-semibold text-fail">safety-critical</span>}</span></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold">Pricing</h2>
        <p className="mt-2 text-muted">One credit per live test. Simulator runs are always free. Prices exclude GST.</p>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.id} className={`rounded-xl border p-6 ${p.highlight ? "border-cobalt-600 ring-2 ring-cobalt-600" : "border-line"}`}>
              <h3 className="text-xl font-semibold">{p.name}</h3>
              <p className="text-sm text-muted">{p.audience}</p>
              <p className="mt-4 font-display text-4xl font-bold">{rupees(p.pricePaise)}</p>
              <p className="text-sm text-muted">{p.credits} tests · {rupees(Math.round(p.pricePaise / p.credits))} per test</p>
              <ul className="mt-4 space-y-1.5 text-[15px]">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              <LinkButton href="/signup" variant={p.highlight ? "primary" : "secondary"} className="mt-6 w-full">Get started</LinkButton>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl space-y-2 px-4 py-8 text-sm text-muted sm:px-6">
          <p>Zipsure AI results are pre-compliance findings, not a type-approval certificate, and not an entry in the government Battery Pack Aadhaar registry. AIS-156 physical tests need an authorised test agency.</p>
          <p>© Zipbolt Innovations Pvt. Ltd., Gurgaon</p>
        </div>
      </footer>
    </div>
  );
}
