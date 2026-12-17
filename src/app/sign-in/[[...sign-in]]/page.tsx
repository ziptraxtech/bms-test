import { SignIn } from "@clerk/nextjs";
import { AuthShell } from "@/components/AuthShell";
import { withBase } from "@/lib/paths";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <AuthShell title="Welcome back." points={["Your reports, QR records and audits", "Field agents and on-site jobs", "Plans, credits and invoices"]}>
      <SignIn path={withBase("/sign-in")} routing="path" signUpUrl={withBase("/sign-up")} fallbackRedirectUrl={withBase("/dashboard")} />
    </AuthShell>
  );
}
