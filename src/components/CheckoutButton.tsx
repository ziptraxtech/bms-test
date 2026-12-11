"use client";
import { withBase } from "@/lib/paths";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui";

declare global {
  interface Window { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: unknown) => void) => void } }
}

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => res();
    s.onerror = () => rej(new Error("Could not load Razorpay Checkout."));
    document.body.appendChild(s);
  });
}

type Purchase = { kind: "credits" | "annual"; planId: string } | { kind: "audit"; reportId: string };

export function CheckoutButton({ purchase, label, primary }: { purchase: Purchase; label: string; primary?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function buy() {
    setBusy(true); setMsg("");
    try {
      const r = await fetch(withBase("/api/billing/order"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(purchase) });
      const o = await r.json();
      if (!r.ok) throw new Error(o.error);
      await loadCheckout();
      const rzp = new window.Razorpay!({
        key: o.keyId, order_id: o.orderId, amount: o.amount, currency: o.currency, name: o.name, description: o.description,
        prefill: o.prefill, theme: { color: "#1240e0" },
        handler: async (resp: Record<string, string>) => {
          const c = await fetch(withBase("/api/billing/confirm"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(resp) });
          const cb = await c.json().catch(() => ({}));
          setMsg(!c.ok ? cb.error || "Payment could not be confirmed. If you were charged, it will be applied automatically within a few minutes."
            : cb.kind === "audit" ? "Payment received. Your audit report is ready."
            : cb.kind === "annual" ? `Payment received. Your plan is active and ${cb.credits} tests were added.`
            : `Payment received. ${cb.credits} credits added.`);
          router.refresh();
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on("payment.failed", () => setMsg("The payment failed. No credits were added."));
      rzp.open();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Button className="w-full" variant={primary ? "primary" : "secondary"} onClick={buy} disabled={busy}>{busy ? "Opening checkout…" : label}</Button>
      {msg && <p className="mt-2 text-sm text-muted">{msg}</p>}
    </div>
  );
}
