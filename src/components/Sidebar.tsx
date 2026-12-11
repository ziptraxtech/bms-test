"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BatteryCharging, ClipboardList, CreditCard, FileCheck2, LayoutDashboard, LogOut, Menu, QrCode, Router, ShieldCheck, UserRound, Users, X } from "lucide-react";
import { cx } from "./ui";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tests/new", label: "New test", icon: BatteryCharging },
  { href: "/reports", label: "Reports", icon: FileCheck2 },
  { href: "/audits", label: "Portfolio audit", icon: ClipboardList },
  { href: "/agents", label: "Field agents", icon: Router },
  { href: "/verify", label: "Verify report", icon: QrCode },
  { href: "/billing", label: "Plans & billing", icon: CreditCard },
];

export function Sidebar({ name, email, meter, admin, logout }: { name: string; email: string; meter: { label: string; value: number | string }; admin: boolean; logout: () => Promise<void> }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const items = admin ? [...NAV, { href: "/admin", label: "Admin", icon: Users }] : NAV;

  const nav = (
    <nav className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon }) => {
        const on = path === href || (href !== "/dashboard" && path.startsWith(href));
        return (
          <Link key={href} href={href} onClick={() => setOpen(false)}
            className={cx("flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium",
              on ? "bg-white/12 text-white" : "text-cobalt-100 hover:bg-white/8 hover:text-white")}>
            <Icon size={18} aria-hidden /> {label}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="mt-auto space-y-3 border-t border-white/15 pt-4">
      <Link href="/billing" className="block rounded-lg bg-white/10 px-3 py-2.5 text-sm text-white hover:bg-white/15">
        <span className="text-cobalt-100">{meter.label}</span>
        <span className="float-right font-display font-bold tabular-nums">{meter.value}</span>
      </Link>
      <div className="px-1 text-sm">
        <p className="truncate font-medium text-white">{name}</p>
        <p className="truncate text-cobalt-100">{email}</p>
      </div>
      <Link href="/onboarding?edit=1" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-cobalt-100 hover:bg-white/8 hover:text-white">
        <UserRound size={16} aria-hidden /> Profile and EV details
      </Link>
      <form action={logout}>
        <button type="submit" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm text-cobalt-100 hover:bg-white/8 hover:text-white">
          <LogOut size={16} aria-hidden /> Sign out
        </button>
      </form>
    </div>
  );

  const brand = (
    <Link href="/dashboard" className="flex items-center gap-2.5 text-white">
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-white text-cobalt-600"><ShieldCheck size={20} aria-hidden /></span>
      <span className="leading-tight"><span className="block font-display text-[17px] font-bold">ZipsureAI CyberSafe</span><span className="block text-xs text-cobalt-100">Energy device security</span></span>
    </Link>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-8 bg-cobalt-600 p-5 lg:flex">
        {brand}{nav}{footer}
      </aside>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between bg-cobalt-600 px-4 py-3 lg:hidden">
        {brand}
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="grid h-11 w-11 place-items-center rounded-lg text-white hover:bg-white/10"><Menu /></button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <aside className="animate-in absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-8 bg-cobalt-600 p-5">
            <div className="flex items-center justify-between">{brand}
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-lg text-white hover:bg-white/10"><X /></button>
            </div>
            {nav}{footer}
          </aside>
        </div>
      )}
    </>
  );
}
