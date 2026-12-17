import { redirect } from "next/navigation";
import { currentUser as clerkCurrentUser } from "@clerk/nextjs/server";
import { AuthShell } from "@/components/AuthShell";
import { accountForSession } from "@/lib/auth";
import { profileComplete } from "@/lib/profile";
import { OnboardingForm } from "./OnboardingForm";

export const metadata = { title: "Your profile" };
export const dynamic = "force-dynamic";

/** After Clerk sign-up (and whenever the profile is incomplete): mobile number, EV brand and model, account type.
 *  Open with ?edit=1 to change the details later. */
export default async function Onboarding({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { clerkId, user } = await accountForSession();
  if (!clerkId) redirect("/sign-in");
  if (profileComplete(user) && (await searchParams).edit !== "1") redirect("/dashboard");
  const cu = await clerkCurrentUser();
  const clerkPhone = cu?.primaryPhoneNumber?.phoneNumber ?? "";
  return (
    <AuthShell title="One step before your free test." points={[
      "Your mobile number links the account to you: one account per number",
      "Your EV's brand and model tell us which battery and charging checks apply",
      "Stored in our database for your reports and support, never sold",
    ]}>
      <OnboardingForm email={cu?.primaryEmailAddress?.emailAddress ?? user?.email ?? ""} initial={{
        name: user?.name ?? [cu?.firstName, cu?.lastName].filter(Boolean).join(" "),
        phone: user?.phone ?? clerkPhone, evBrand: user?.evBrand ?? "", evModel: user?.evModel ?? "",
        accountType: user?.accountType ?? "individual", organisation: user?.organisation ?? "", gstin: "",
      }} />
    </AuthShell>
  );
}
