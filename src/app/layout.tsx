import type { Metadata, Viewport } from "next";
import { Worker } from "@/components/Worker";
import "./globals.css";
export const metadata: Metadata = {
  title: "TradeMetrics",
  description: "Personal trading journal",
  icons: { apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = {
  themeColor: "#059669",
  viewportFit: "cover",
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Worker />
        {children}
      </body>
    </html>
  );
}
