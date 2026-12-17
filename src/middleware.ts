import { clerkMiddleware } from "@clerk/nextjs/server";

// Clerk reads the session on every request so pages and API routes can call auth(). Access is checked where the
// data is (requireUser / currentUser), not here. Field-agent routes (/api/agent/*) authenticate with their own
// bearer tokens and simply have no Clerk session.
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
