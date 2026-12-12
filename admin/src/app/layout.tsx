import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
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
      <body className="min-h-full bg-cream text-charcoal">
        <header className="border-b border-gold/25 bg-maroon text-cream">
          <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-gold/60 bg-maroon-deep font-serif text-sm font-bold text-gold">
                MFC
              </span>
              <div>
                <span className="font-serif text-lg font-bold text-cream">
                  MFC Admin
                </span>
                <span className="ml-2 text-xs text-gold/90">Operations</span>
              </div>
            </div>
            <span className="text-xs font-medium text-cream/80">
              Manikanta Food Court
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </body>
    </html>
  );
}
