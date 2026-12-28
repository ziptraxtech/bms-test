import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { LinkButton } from "./ui";
import { LEGAL_LINKS } from "@/lib/legal";

export async function PublicShell({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <div className="app-shell min-h-dvh bg-surface">
      <header className="no-print border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-cobalt-600 text-white"><ShieldCheck size={20} aria-hidden /></span>
            <span className="font-display text-lg font-bold">ZipsureAI CyberSafe</span>
          </Link>
          {user ? <LinkButton href="/dashboard" variant="secondary">Dashboard</LinkButton> : <LinkButton href="/sign-in" variant="ghost">Sign in</LinkButton>}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">{children}</main>
      <footer className="no-print mx-auto flex max-w-5xl flex-wrap gap-4 px-4 pb-8 text-sm text-muted sm:px-6">
        {LEGAL_LINKS.map((l) => <Link key={l.href} href={l.href} className="hover:text-ink hover:underline">{l.label}</Link>)}
      </footer>
    </div>
  );
}
