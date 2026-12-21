import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import { withBase } from "@/lib/paths";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "ZipsureAI CyberSafe · Energy device security testing", template: "%s · ZipsureAI CyberSafe" },
  description: "Security testing and standards-mapped audit reports for EV and home batteries, chargers, connected energy devices, BESS and solar plants, and vehicles.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1240e0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${grotesk.variable}`}>
      <body>
        <ClerkProvider signInUrl={withBase("/sign-in")} signUpUrl={withBase("/sign-up")} afterSignOutUrl={withBase("/")}
          appearance={{ variables: { colorPrimary: "#1240e0", borderRadius: "0.75rem", fontFamily: "var(--font-inter)" } }}>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
