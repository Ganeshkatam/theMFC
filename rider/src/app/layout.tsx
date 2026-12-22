import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { InstallAppBanner } from "@/components/InstallAppBanner";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#431407",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "MFC Rider · Delivery Partner App",
  description: "Installable mobile delivery partner app for Sri Manikanta (MFC).",
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "MFC Rider",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RiderRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-page text-ink">
        {children}
        <InstallAppBanner />
      </body>
    </html>
  );
}
