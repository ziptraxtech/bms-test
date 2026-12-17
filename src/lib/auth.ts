import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "./db";
import { profileComplete } from "./profile";

// Sign-in is Clerk's (email, verified by Clerk). The CyberSafe account in Neon is linked by clerkId and is created
// on /onboarding, which also collects the mobile number and EV brand/model. Every test, free ones included,
// needs a completed profile.

const SELECT = {
  id: true, clerkId: true, email: true, name: true, organisation: true, role: true, credits: true, accountType: true,
  phone: true, phoneVerified: true, evBrand: true, evModel: true, onboardedAt: true,
} as const;

/** The CyberSafe account of the signed-in Clerk user, if it exists (complete or not). */
export async function accountForSession() {
  const { userId } = await auth();
  if (!userId) return { clerkId: null, user: null };
  return { clerkId: userId, user: await prisma.user.findUnique({ where: { clerkId: userId }, select: SELECT }) };
}

/** For API routes and server code: the signed-in user with a completed profile, or null. */
export async function currentUser() {
  const { user } = await accountForSession();
  return user && profileComplete(user) ? user : null;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** For pages: signed-out visitors go to sign-in; signed-in users without a complete profile go to onboarding. */
export async function requireUser(): Promise<SessionUser> {
  const { clerkId, user } = await accountForSession();
  if (!clerkId) redirect("/sign-in");
  if (!user || !profileComplete(user)) redirect("/onboarding");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const u = await requireUser();
  if (u.role !== "ADMIN") redirect("/dashboard");
  return u;
}
