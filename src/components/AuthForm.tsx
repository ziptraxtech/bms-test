"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Button, Field, Input, Notice } from "./ui";
import type { FormState } from "@/app/actions";

export function AuthForm({ mode, action, next }: { mode: "login" | "signup"; action: (s: FormState, fd: FormData) => Promise<FormState>; next?: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  const signup = mode === "signup";
  return (
    <form action={run} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      {signup && (
        <>
          <Field label="Your name" htmlFor="name"><Input id="name" name="name" autoComplete="name" required /></Field>
          <Field label="Organisation" htmlFor="organisation" hint="Workshop, fleet, OEM or test lab"><Input id="organisation" name="organisation" autoComplete="organization" /></Field>
        </>
      )}
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Password" htmlFor="password" hint={signup ? "At least 10 characters" : undefined}>
        <Input id="password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={signup ? 10 : 1} />
      </Field>
      {state?.error && <Notice tone="fail">{state.error}</Notice>}
      <Button type="submit" disabled={pending} className="w-full">{pending ? "Please wait…" : signup ? "Create account" : "Sign in"}</Button>
      <p className="text-center text-sm text-muted">
        {signup ? <>Already have an account? <Link className="font-semibold text-cobalt-600" href="/login">Sign in</Link></>
          : <>New to Zipsure? <Link className="font-semibold text-cobalt-600" href="/signup">Create an account</Link></>}
      </p>
    </form>
  );
}
