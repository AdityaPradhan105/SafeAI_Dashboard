import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ServicePulse — Operational Clarity & Service Usage Analytics",
  description:
    "Operations intelligence dashboard transforming multi-service telemetry into actionable usage, reliability, latency, and cost insights.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#070C17] text-slate-100 antialiased selection:bg-sky-500/30 selection:text-sky-100">
        {children}
      </body>
    </html>
  );
}
