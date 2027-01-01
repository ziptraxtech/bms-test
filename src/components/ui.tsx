import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { TestOutcome, VerdictName } from "@/lib/bms/types";

export const cx = clsx;

type BtnVariant = "primary" | "secondary" | "ghost" | "danger";
const btn: Record<BtnVariant, string> = {
  primary: "bg-cobalt-600 text-white hover:bg-cobalt-700 border-cobalt-600",
  secondary: "bg-white text-cobalt-600 border-cobalt-200 hover:border-cobalt-600",
  ghost: "bg-transparent text-muted border-transparent hover:bg-surface hover:text-ink",
  danger: "bg-white text-fail border-fail/40 hover:border-fail",
};
const btnBase = "inline-flex items-center justify-center gap-2 rounded-lg border px-4 min-h-11 text-[15px] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: BtnVariant }) {
  return <button className={cx(btnBase, btn[variant], className)} {...p} />;
}
export function LinkButton({ variant = "primary", className, ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant }) {
  return <Link className={cx(btnBase, btn[variant], className)} {...p} />;
}

export function Card({ className, children, title, action }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx("rounded-xl border border-line bg-white", className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
          <h2 className="text-[17px] font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-bold leading-tight sm:text-[32px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p className="text-[13px] text-muted">{hint}</p>}
      {error && <p className="text-[13px] text-fail">{error}</p>}
    </div>
  );
}

const inputCls = "w-full rounded-lg border border-line bg-white px-3 py-2.5 min-h-11 text-[16px] placeholder:text-muted/60 focus:border-cobalt-500 focus:outline-none";
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cx(inputCls, className)} {...p} />;
export const Select = ({ className, ...p }: ComponentProps<"select">) => <select className={cx(inputCls, className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea className={cx(inputCls, "min-h-20", className)} {...p} />;

const OUT: Record<TestOutcome | "run", { label: string; cls: string }> = {
  pass: { label: "Pass", cls: "bg-pass-bg text-pass" },
  warn: { label: "Warning", cls: "bg-warn-bg text-warn" },
  fail: { label: "Fail", cls: "bg-fail-bg text-fail" },
  na: { label: "Not tested", cls: "bg-surface text-muted" },
  run: { label: "Running", cls: "bg-cobalt-50 text-cobalt-600" },
};
export function OutcomeBadge({ outcome }: { outcome: TestOutcome | "run" }) {
  const o = OUT[outcome];
  return <span className={cx("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", o.cls)}>{o.label}</span>;
}

const VER: Record<VerdictName, string> = {
  FIT: "bg-pass-bg text-pass",
  CONDITIONAL: "bg-warn-bg text-warn",
  UNFIT: "bg-fail-bg text-fail",
};
export function VerdictBadge({ verdict, size = "sm" }: { verdict: VerdictName; size?: "sm" | "lg" }) {
  return (
    <span className={cx("inline-flex rounded-md font-display font-bold", VER[verdict], size === "lg" ? "px-3 py-1 text-2xl" : "px-2 py-0.5 text-xs")}>
      {verdict}
    </span>
  );
}

export function GradeTile({ grade, size = 56 }: { grade: string; size?: number }) {
  const bg = grade === "A" ? "bg-cobalt-600" : grade === "B" ? "bg-warn" : "bg-fail";
  return (
    <span style={{ width: size, height: size, fontSize: size * 0.55 }} className={cx("inline-grid place-items-center rounded-xl font-display font-bold text-white", bg)}>
      {grade}
    </span>
  );
}

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-white p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-[32px] font-bold leading-none tabular-nums">{value}</p>
      {note && <p className="mt-2 text-[13px] text-muted">{note}</p>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface px-6 py-10 text-center">
      <p className="font-display text-lg font-semibold">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-muted">{children}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "fail"; children: ReactNode }) {
  const c = tone === "fail" ? "border-fail bg-fail-bg/60" : tone === "warn" ? "border-warn bg-warn-bg/60" : "border-cobalt-500 bg-cobalt-50";
  return <div className={cx("rounded-r-lg border-l-4 px-4 py-3 text-sm", c)}>{children}</div>;
}

export const fmtDate = (d: Date | string | number) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
