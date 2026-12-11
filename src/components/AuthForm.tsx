"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Button, Field, Input, Notice } from "./ui";
import type { FormState } from "@/app/actions";

/** Email + password sign-in / sign-up, shown inside AuthShell. Mobile number and EV details come next, on /onboarding. */
export function AuthForm({ mode, action, next }: { mode: "login" | "signup"; action: (s: FormState, fd: FormData) => Promise<FormState>; next?: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  const signup = mode === "signup";
  return (
    <form action={run} className="w-full max-w-sm space-y-4">
      <div>
        <h2 className="text-2xl font-bold">{signup ? "Create your account" : "Sign in"}</h2>
        <p className="mt-1 text-sm text-muted">{signup ? "Next you'll add your mobile number and EV details." : "Your reports, audits and field agents."}</p>
      </div>
      {next && <input type="hidden" name="next" value={next} />}
      {signup && <Field label="Your name" htmlFor="name"><Input id="name" name="name" autoComplete="name" required /></Field>}
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Password" htmlFor="password" hint={signup ? "At least 10 characters" : undefined}>
        <Input id="password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={signup ? 10 : 1} />
      </Field>
      {state?.error && <Notice tone="fail">{state.error}</Notice>}
      <Button type="submit" disabled={pending} className="w-full">{pending ? "Please wait…" : signup ? "Create account" : "Sign in"}</Button>
      <p className="text-center text-sm text-muted">
        {signup ? <>Already have an account? <Link className="font-semibold text-cobalt-600" href="/sign-in">Sign in</Link></>
          : <>New to CyberSafe? <Link className="font-semibold text-cobalt-600" href="/sign-up">Create an account</Link></>}
      </p>
    </form>
  );
}
