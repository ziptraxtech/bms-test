import Link from "next/link";
import { BadgeCheck, ShieldCheck } from "lucide-react";

/** Two-column frame for the Clerk sign-in / sign-up / onboarding pages, in the landing page's theme. */
export function AuthShell({ children, title, points }: { children: React.ReactNode; title: string; points: string[] }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="relative hidden overflow-hidden bg-[#070d2b] p-10 text-white lg:flex lg:flex-col">
        <div className="cs-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        <Link href="/" className="relative flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-cobalt-500 to-cobalt-700 ring-1 ring-white/20"><ShieldCheck size={20} aria-hidden /></span>
          <span className="font-display text-lg font-bold">ZipsureAI <span className="text-signal">CyberSafe</span></span>
        </Link>
        <div className="relative my-auto max-w-md">
          <h1 className="text-4xl font-bold leading-tight">{title}</h1>
          <ul className="mt-8 space-y-3 text-cobalt-100">
            {points.map((p) => <li key={p} className="flex gap-2.5"><BadgeCheck size={20} className="shrink-0 text-signal" aria-hidden />{p}</li>)}
          </ul>
        </div>
        <p className="relative text-sm text-cobalt-200">© Zipbolt Innovations Pvt. Ltd., Gurgaon</p>
      </div>
      <div className="flex flex-col items-center justify-center bg-surface px-4 py-10">
        <Link href="/" className="mb-6 flex items-center gap-2 lg:hidden">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-cobalt-600 text-white"><ShieldCheck size={20} aria-hidden /></span>
          <span className="font-display text-lg font-bold">ZipsureAI CyberSafe</span>
        </Link>
        {children}
      </div>
    </div>
  );
}
