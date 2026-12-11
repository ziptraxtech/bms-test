import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { accountForSession } from "@/lib/auth";
import { login } from "../actions";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if ((await accountForSession()).user) redirect("/dashboard");
  const { next } = await searchParams;
  return (
    <AuthShell title="Welcome back." points={["Your reports, QR records and audits", "Field agents and on-site jobs", "Plans, credits and invoices"]}>
      <AuthForm mode="login" action={login} next={next} />
    </AuthShell>
  );
}
