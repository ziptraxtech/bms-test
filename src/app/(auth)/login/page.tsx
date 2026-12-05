import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { currentUser } from "@/lib/auth";
import { login } from "../../actions";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await currentUser()) redirect("/dashboard");
  const { next } = await searchParams;
  return (
    <>
      <h1 className="mb-1 text-3xl font-bold">Sign in</h1>
      <p className="mb-6 text-muted">Run tests, issue reports and manage credits.</p>
      <AuthForm mode="login" action={login} next={next} />
    </>
  );
}
