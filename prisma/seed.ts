// Creates the first admin account from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (email + password sign-in).
// An existing account with that email is promoted to admin; its password is left as it is.
// The admin still completes /onboarding (mobile number, EV details) on first sign-in, like everyone else.
// Emails in ADMIN_EMAILS also become admins when they complete onboarding.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;

if (!email || !password || password.length < 10) {
  console.error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (10+ chars) first.");
  process.exit(1);
}

await prisma.user.upsert({
  where: { email },
  update: { role: "ADMIN" },
  create: { email, name: "Zipsure Admin", passwordHash: await bcrypt.hash(password, 12), role: "ADMIN" },
});
console.log(`Admin ready: ${email}`);
await prisma.$disconnect();
