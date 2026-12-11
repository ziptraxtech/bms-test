"use client";
import { useActionState } from "react";
import { adminGrant, adminGrantPlan } from "@/app/actions";
import { ANNUAL_PLANS } from "@/lib/plans";
import { Button, Input, Select } from "./ui";

export function GrantForm({ userId }: { userId: string }) {
  const [state, run, pending] = useActionState(adminGrant, undefined);
  return (
    <form action={run} className="flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <Input name="amount" type="number" min={1} max={10000} defaultValue={10} aria-label="Credits to add" className="w-24" />
      <Button type="submit" variant="secondary" disabled={pending}>Add</Button>
      {state?.error && <span className="text-sm text-fail">{state.error}</span>}
      {state?.ok && <span className="text-sm text-pass">{state.ok}</span>}
    </form>
  );
}

/** For B2B customers paying by invoice: start or extend an annual plan. */
export function GrantPlanForm({ userId }: { userId: string }) {
  const [state, run, pending] = useActionState(adminGrantPlan, undefined);
  return (
    <form action={run} className="flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <Select name="planId" aria-label="Annual plan" className="w-48">{ANNUAL_PLANS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
      <Button type="submit" variant="secondary" disabled={pending}>Start plan</Button>
      {state?.error && <span className="text-sm text-fail">{state.error}</span>}
      {state?.ok && <span className="text-sm text-pass">{state.ok}</span>}
    </form>
  );
}
