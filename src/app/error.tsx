"use client";
import { useEffect } from "react";
import { Button, LinkButton } from "@/components/ui";

// Shown when a page throws on the server or in the browser. The digest lets support find the matching
// entry in the Vercel logs without the page ever showing the underlying error text to the visitor.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="grid min-h-dvh place-items-center bg-surface px-4">
      <div className="max-w-md text-center">
        <p className="font-display text-6xl font-bold text-cobalt-600">Error</p>
        <h1 className="mt-2 text-2xl font-bold">Something went wrong</h1>
        <p className="mt-1 text-muted">Nothing you entered was lost or changed. Try again, and if it keeps happening, send us the reference below.</p>
        {error.digest && <p className="mt-3 font-mono text-sm text-muted">Reference {error.digest}</p>}
        <div className="mt-6 flex justify-center gap-2"><Button onClick={reset}>Try again</Button><LinkButton href="/" variant="secondary">Home</LinkButton></div>
      </div>
    </div>
  );
}
