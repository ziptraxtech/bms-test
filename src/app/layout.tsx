import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "Zipsure CyberSafe · Wireless security testing", template: "%s · Zipsure CyberSafe" },
  description: "Wireless EV BMS security testing aligned to AIS-156 Clause 6.12, with signed fitness reports linked to the Battery Pack Aadhaar.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1240e0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${grotesk.variable}`}>
      <body>{children}</body>
    </html>
  );
}
