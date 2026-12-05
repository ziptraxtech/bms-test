import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { currentUser } from "@/lib/auth";
import { signup } from "../../actions";

export const metadata = { title: "Create account" };

export default async function SignupPage() {
  if (await currentUser()) redirect("/dashboard");
  return (
    <>
      <h1 className="mb-1 text-3xl font-bold">Create your account</h1>
      <p className="mb-6 text-muted">Simulator tests are free. Buy credits when you are ready to test real packs.</p>
      <AuthForm mode="signup" action={signup} />
    </>
  );
}
