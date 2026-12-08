import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Worker } from "@/components/Worker";
import { themeScript } from "@/lib/theme";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "TradeMetrics", template: "%s – TradeMetrics" },
  description: "Personal trading journal",
  icons: { icon: "/icons/192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "TradeMetrics", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  themeColor: "#059669",
  viewportFit: "cover",
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Worker />
        {children}
      </body>
    </html>
  );
}
