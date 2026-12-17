import { SignUp } from "@clerk/nextjs";
import { AuthShell } from "@/components/AuthShell";
import { withBase } from "@/lib/paths";

export const metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <AuthShell title="Run your free wireless test." points={[
      "Sign up with your email, verified by a one-time code",
      "Add your mobile number and your EV's brand and model",
      "Then test your battery's Bluetooth from your browser, once, free",
    ]}>
      <SignUp path={withBase("/sign-up")} routing="path" signInUrl={withBase("/sign-in")} forceRedirectUrl={withBase("/onboarding")} />
    </AuthShell>
  );
}
