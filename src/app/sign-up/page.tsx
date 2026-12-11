import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { accountForSession } from "@/lib/auth";
import { signup } from "../actions";

export const metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

export default async function SignUpPage() {
  if ((await accountForSession()).user) redirect("/dashboard");
  return (
    <AuthShell title="Run your free wireless test." points={[
      "Sign up with your email and a password",
      "Add your mobile number and your EV's brand and model",
      "Then test your battery's Bluetooth from your browser, once, free",
    ]}>
      <AuthForm mode="signup" action={signup} />
    </AuthShell>
  );
}
