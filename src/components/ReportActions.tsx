"use client";
import { withBase } from "@/lib/paths";
import { useState } from "react";
import { Download, Link2, Printer } from "lucide-react";
import { Button } from "./ui";

export function ReportActions({ id, url }: { id: string; url: string }) {
  const [msg, setMsg] = useState("");
  return (
    <div className="no-print">
      <div className="flex flex-wrap gap-2">
        <a href={withBase(`/api/reports/${id}/bin`)} download={`${id}.bin`} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-cobalt-600 bg-cobalt-600 px-4 text-[15px] font-semibold text-white hover:bg-cobalt-700">
          <Download size={18} aria-hidden /> Download signed BIN
        </a>
        <Button variant="secondary" onClick={() => window.print()}><Printer size={18} aria-hidden /> Print / PDF</Button>
        <Button variant="secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(url); setMsg("Link copied."); } catch { setMsg(url); }
        }}><Link2 size={18} aria-hidden /> Copy record link</Button>
      </div>
      {msg && <p className="mt-2 text-sm text-muted">{msg}</p>}
    </div>
  );
}
