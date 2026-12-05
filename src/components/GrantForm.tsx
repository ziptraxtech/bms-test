"use client";
import { useActionState } from "react";
import { adminGrant } from "@/app/actions";
import { Button, Input } from "./ui";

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
