// Admins are no longer seeded with a password: sign-in is Clerk's. List admin emails in ADMIN_EMAILS
// (comma-separated); they become admins when they complete /onboarding. This script promotes any that already
// have an account.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const emails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
if (!emails.length) {
  console.error("Set ADMIN_EMAILS first, e.g. ADMIN_EMAILS=you@zipsureai.com");
  process.exit(1);
}
const r = await prisma.user.updateMany({ where: { email: { in: emails } }, data: { role: "ADMIN" } });
console.log(`Promoted ${r.count} existing account(s). Others become admin when they complete onboarding.`);
await prisma.$disconnect();
