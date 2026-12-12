import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { DeploymentNotifier } from "@/components/DeploymentNotifier";
import "./globals.css";

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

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
    <html lang="en" className={`${playfair.variable} ${inter.variable} h-full`}>
      <body className="min-h-full bg-gray-50 text-charcoal">
        <header className="sticky top-0 z-30 border-b border-border-warm bg-white">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-10">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-maroon text-sm font-bold text-white">
                MFC
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-bold leading-tight text-charcoal">
                  MFC Admin
                </span>
                <span className="text-[11px] font-medium text-gold">
                  Manikanta Food Court Operations
                </span>
              </div>
            </div>
            <span className="rounded-full border border-border-warm bg-gray-50 px-3 py-1 text-xs font-medium text-grey">
              Store Operations
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
          {children}
        </main>
        <DeploymentNotifier />
      </body>
    </html>
  );
}
