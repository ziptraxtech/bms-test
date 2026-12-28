"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { completeOnboarding, type OnboardingState } from "./actions";
import { EV_BRANDS } from "@/lib/profile";

const input = "mt-1 block min-h-11 w-full rounded-lg border border-line bg-white px-3 focus:border-cobalt-500";
const label = "block text-sm font-medium";

export function OnboardingForm({ initial, email }: {
  email: string;
  initial: { name: string; phone: string; evBrand: string; evModel: string; accountType: string; organisation: string; gstin: string };
}) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(completeOnboarding, undefined);
  const known = Object.values(EV_BRANDS).some((l) => (l as readonly string[]).includes(initial.evBrand));
  const [brand, setBrand] = useState(initial.evBrand ? (known ? initial.evBrand : "Other") : "");
  const [type, setType] = useState(initial.accountType || "individual");

  return (
    <form action={action} className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-white p-6 shadow-xl shadow-cobalt-900/5">
      <div>
        <h1 className="text-2xl font-bold">Complete your profile</h1>
        <p className="mt-1 text-sm text-muted">Needed for every test, including your free one. Signed in as <span className="font-medium text-ink">{email}</span>.</p>
      </div>

      <label className={label}>Full name<input name="name" required defaultValue={initial.name} autoComplete="name" className={input} /></label>

      <label className={label}>Mobile number
        <div className="mt-1 flex">
          <span className="grid min-h-11 place-items-center rounded-l-lg border border-r-0 border-line bg-surface px-3 text-sm text-muted">+91</span>
          <input name="phone" required inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" defaultValue={initial.phone.replace(/^\+91/, "")}
            className="block min-h-11 w-full rounded-r-lg border border-line bg-white px-3 focus:border-cobalt-500" />
        </div>
        <span className="mt-1 block text-xs text-muted">One CyberSafe account per mobile number. We use it for test and report updates.</span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>EV brand
          <select name="evBrand" required value={brand} onChange={(e) => setBrand(e.target.value)} className={input}>
            <option value="" disabled>Choose…</option>
            {Object.entries(EV_BRANDS).map(([group, list]) => (
              <optgroup key={group} label={group}>{list.map((b) => <option key={`${group}-${b}`} value={b}>{b}</option>)}</optgroup>
            ))}
            <option value="Other">Other</option>
          </select>
        </label>
        <label className={label}>EV model<input name="evModel" required defaultValue={initial.evModel} placeholder="e.g. 450X, Nexon EV" className={input} /></label>
      </div>
      {brand === "Other" && <label className={label}>Brand name<input name="evBrandOther" required defaultValue={known ? "" : initial.evBrand} className={input} /></label>}

      <fieldset>
        <legend className={label}>Account for</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {[["individual", "Myself / home"], ["business", "A business"]].map(([v, l]) => (
            <label key={v} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${type === v ? "border-cobalt-600 bg-cobalt-50" : "border-line"}`}>
              <input type="radio" name="accountType" value={v} checked={type === v} onChange={() => setType(v)} /> {l}
            </label>
          ))}
        </div>
      </fieldset>
      {type === "business" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>Company name<input name="organisation" required defaultValue={initial.organisation} className={input} /></label>
          <label className={label}>GSTIN <span className="text-muted">(optional)</span><input name="gstin" defaultValue={initial.gstin} maxLength={15} className={`${input} uppercase`} /></label>
        </div>
      )}

      <label className="flex gap-2 text-sm text-muted">
        <input type="checkbox" name="consent" required className="mt-1" />
        <span>I will only test devices I own or have written permission to test, and I agree to the <Link href="/terms" target="_blank" className="text-cobalt-600 underline">terms</Link> and <Link href="/privacy" target="_blank" className="text-cobalt-600 underline">privacy policy</Link>.</span>
      </label>

      {state?.error && <p role="alert" className="rounded-lg bg-fail-bg px-3 py-2 text-sm text-fail">{state.error}</p>}
      <button disabled={pending} className="min-h-12 w-full rounded-xl bg-cobalt-600 font-semibold text-white hover:bg-cobalt-700 disabled:opacity-60">
        {pending ? "Saving…" : "Save and continue"}
      </button>
    </form>
  );
}
