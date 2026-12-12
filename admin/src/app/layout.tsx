import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AdminProvider } from "@/components/AdminProvider";
import { AdminShell } from "@/components/AdminShell";
import { DeploymentNotifier } from "@/components/DeploymentNotifier";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "MFC Admin · Manikanta Food Court Operations",
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="min-h-full bg-page text-ink">
        <AdminProvider>
          <AdminShell>{children}</AdminShell>
        </AdminProvider>
        <DeploymentNotifier />
      </body>
    </html>
  );
}
