import { requireUser } from "@/lib/auth";
import { Sidebar } from "@/components/Sidebar";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const admin = user.role === "ADMIN";
  return (
    <div className="min-h-dvh bg-surface">
      <Sidebar name={user.name} email={user.email} credits={admin ? "∞" : user.credits} admin={admin} logout={logout} />
      <main className="px-4 py-6 sm:px-6 lg:ml-64 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
