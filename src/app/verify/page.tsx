import { PublicShell } from "@/components/PublicShell";
import { VerifyPanel } from "@/components/VerifyPanel";

export const metadata = { title: "Verify a report" };

export default function VerifyPage() {
  return (
    <PublicShell>
      <h1 className="text-3xl font-bold">Verify a fitness report</h1>
      <p className="mt-1 max-w-2xl text-muted">Check a Zipsure BIN file, scan a report&apos;s QR code, or type its ID. Anyone can do this; no account is needed.</p>
      <div className="mt-6"><VerifyPanel /></div>
    </PublicShell>
  );
}
