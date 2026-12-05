import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/cybersafe";

const nextConfig: NextConfig = {
  // Served as https://zipsureai.com/cybersafe behind the main site's load balancer or proxy.
  basePath,
  output: "standalone",
  poweredByHeader: false,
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
