import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-cobalt-600 p-10 text-white lg:flex">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-white text-cobalt-600"><ShieldCheck size={20} aria-hidden /></span>
          <span className="font-display text-lg font-bold">Zipsure AI</span>
        </Link>
        <div>
          <p className="font-display text-4xl font-bold leading-tight">Can a stranger&apos;s phone switch off this battery?</p>
          <p className="mt-4 max-w-md text-cobalt-100">Zipsure tests an EV battery&apos;s Bluetooth BMS the way an unauthorised app would, then issues a signed fitness report linked to the pack&apos;s Battery Aadhaar.</p>
        </div>
        <p className="text-sm text-cobalt-100">Zipbolt Innovations Pvt. Ltd., Gurgaon</p>
      </div>
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
