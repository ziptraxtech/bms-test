import type { NextConfig } from "next";

// Vercel builds (VERCEL=1) serve the app at the domain root; elsewhere it defaults to /cybersafe.
// NEXT_PUBLIC_BASE_PATH, when set, always wins.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? (process.env.VERCEL ? "" : "/cybersafe");

const nextConfig: NextConfig = {
  // Served as https://zipsureai.com/cybersafe behind the main site's load balancer or proxy.
  basePath,
  // Inline the resolved value so src/lib/paths.ts (server and client) uses the same base path.
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  output: "standalone",
  poweredByHeader: false,
  // Old sign-in addresses, kept working.
  async redirects() {
    return [
      { source: "/login", destination: "/sign-in", permanent: true },
      { source: "/signup", destination: "/sign-up", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Web Bluetooth and the camera (QR scanning) must be allowed for this origin.
          { key: "Permissions-Policy", value: "bluetooth=(self), camera=(self)" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
