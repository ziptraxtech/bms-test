import Link from "next/link";
import type { ReactNode } from "react";
import { PublicShell } from "./PublicShell";
import { LEGAL_CONTACT, LEGAL_ENTITY, LEGAL_LINKS, LEGAL_UPDATED } from "@/lib/legal";

export { LEGAL_CONTACT, LEGAL_ENTITY };

/** Shared layout for the terms, privacy and refund pages. */
export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <PublicShell>
      <article className="max-w-3xl space-y-6 text-[15px] leading-relaxed [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5">
        <header>
          <h1 className="text-3xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-muted">ZipsureAI CyberSafe, operated by {LEGAL_ENTITY}, Gurgaon, Haryana, India. Last updated {LEGAL_UPDATED}.</p>
        </header>
        <p>{intro}</p>
        {children}
        <h2>Contact</h2>
        <p>Questions, complaints and requests about this page go to <a className="text-cobalt-600 hover:underline" href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>. We reply within 7 working days.</p>
        <nav className="flex flex-wrap gap-4 border-t border-line pt-4 text-sm">
          {LEGAL_LINKS.map((l) => <Link key={l.href} href={l.href} className="text-cobalt-600 hover:underline">{l.label}</Link>)}
        </nav>
      </article>
    </PublicShell>
  );
}
