import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { SchoolProvider } from "@/context/SchoolContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "VidyaSetu School OS — Smart School Automation PWA",
  description:
    "Executive School Management, Fee Collection, GPS/QR Staff Attendance, Live Bus Tracking & Academic ERP for Indian English-Medium Schools.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VidyaSetu OS",
  },
};

export const viewport: Viewport = {
  themeColor: "#3730a3",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="ambient-mesh-bg antialiased text-slate-900 selection:bg-indigo-600 selection:text-white">
        <SchoolProvider>
          {children}
          <Toaster
            position="top-right"
            richColors
            toastOptions={{
              className:
                "!rounded-2xl !border !border-white/60 !backdrop-blur-xl !shadow-xl",
            }}
          />
        </SchoolProvider>
      </body>
    </html>
  );
}
