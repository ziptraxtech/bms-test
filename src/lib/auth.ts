import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./db";
import { profileComplete } from "./profile";

// Sign-in is by email and password, with a signed session cookie. The profile (mobile number, EV brand and model)
// is completed on /onboarding, and every test, free ones included, needs a completed profile.
// Moving to Clerk later only changes this file and the sign-in/sign-up pages: the rest of the app uses the
// exports below.

const COOKIE = "zs_session";
const MAX_AGE = 60 * 60 * 24 * 14; // 14 days

const SELECT = {
  id: true, email: true, name: true, organisation: true, role: true, credits: true, accountType: true,
  phone: true, phoneVerified: true, evBrand: true, evModel: true, onboardedAt: true,
} as const;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
  return new TextEncoder().encode(s);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

async function sessionUserId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

/** The signed-in account, if any (complete profile or not). */
export async function accountForSession() {
  const id = await sessionUserId();
  if (!id) return { user: null };
  return { user: await prisma.user.findUnique({ where: { id }, select: SELECT }) };
}

/** For API routes and server code: the signed-in user with a completed profile, or null. */
export async function currentUser() {
  const { user } = await accountForSession();
  return user && profileComplete(user) ? user : null;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** For pages: signed-out visitors go to sign-in; signed-in users without a complete profile go to onboarding. */
export async function requireUser(): Promise<SessionUser> {
  const { user } = await accountForSession();
  if (!user) redirect("/sign-in");
  if (!profileComplete(user)) redirect("/onboarding");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const u = await requireUser();
  if (u.role !== "ADMIN") redirect("/dashboard");
  return u;
}
