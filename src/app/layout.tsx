import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "ZipsureAI CyberSafe · Energy device security testing", template: "%s · ZipsureAI CyberSafe" },
  description: "Security testing and standards-mapped audit reports for EV batteries, chargers, BESS sites and vehicles, for owners and businesses.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1240e0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${grotesk.variable}`}>
      <body>{children}</body>
    </html>
  );
}
