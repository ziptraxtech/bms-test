import { requireUser } from "@/lib/auth";
import { liveTestAllowance } from "@/lib/entitlements";
import { Sidebar } from "@/components/Sidebar";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const admin = user.role === "ADMIN";
  const allowance = admin || user.credits > 0 ? null : await liveTestAllowance(user);
  const meter = admin ? { label: "Live-test credits", value: "∞" }
    : allowance ? { label: "Free wireless test", value: allowance.freeLeft ? "Available" : "Used" }
    : { label: "Live-test credits", value: user.credits };
  return (
    <div className="min-h-dvh bg-surface">
      <Sidebar name={user.name} email={user.email} meter={meter} admin={admin} logout={logout} />
      <main className="px-4 py-6 sm:px-6 lg:ml-64 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
