import type { Metadata } from "next";
import { headers } from "next/headers";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { readStoreSafe } from "@/lib/store";
import { AppShell } from "@/components/AppShell";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-dynamic";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Manikanta Food Court (MFC) & Sri Manikanta Sweets & Bakery · Since 1996",
    template: "%s | Manikanta Food Court & Sri Manikanta Sweets",
  },
  description:
    "Traditional Andhra sweets, bakery, custom celebration cakes, bulk catering, and two-story family dining in Bheemunipatnam — serving Thagarapuvalasa, Sangivalasa, and Pydibhimavaram since December 2, 1996.",
  keywords: [
    "Manikanta Food Court",
    "Sri Manikanta Sweets and Bakery",
    "Thagarapuvalasa restaurant",
    "Bheemunipatnam sweets",
    "Sangivalasa food court",
    "Pydibhimavaram sweets",
    "Andhra sweets Visakhapatnam",
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const result = await readStoreSafe();

  if (!result.ok) {
    return (
      <html
        lang="en"
        className={`${jakarta.variable} ${playfair.variable} h-full antialiased`}
      >
        <body className="flex min-h-full items-center justify-center bg-cream p-6 text-charcoal">
          <main className="mfc-card-shadow max-w-md rounded-[16px] border border-border-warm bg-surface p-8 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-[10px] bg-maroon font-serif text-lg font-bold text-gold">
              MFC
            </span>
            <h1 className="mt-4 font-serif text-2xl font-bold text-charcoal">
              Manikanta Food Court
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-grey">
              {result.reason === "not-configured"
                ? "The hosted API endpoint is not configured yet. Set MFC_API_URL and NEXT_PUBLIC_MFC_API_URL in your deployment environment."
                : "We couldn't connect to the MFC API right now. Check your connection and retry."}
            </p>
          </main>
        </body>
      </html>
    );
  }

  const store = result.data;
  const headerStore = await headers();
  const isAdminSurface = headerStore.get("x-mfc-surface") === "admin";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: store.brand.name,
    legalName: store.brand.legalName,
    foundingDate: "1996-12-02",
    servesCuisine: ["Andhra Sweets", "Bakery", "Biryani", "North Indian", "Indo-Chinese", "Tandoori"],
    address: {
      "@type": "PostalAddress",
      streetAddress: "Door No. 1-49-163, Bheemili–Thagarapuvalasa Rd, Adarsa Nagar / Sri Nagar",
      addressLocality: "Thagarapuvalasa, Bheemunipatnam",
      addressRegion: "AP",
      postalCode: "531162",
      addressCountry: "IN",
    },
    telephone: "+918083444888",
    email: store.brand.email,
    sameAs: [
      store.brand.socials.youtube,
      store.brand.socials.instagram,
      store.brand.socials.facebook,
      store.brand.socials.indiamart,
    ],
  };

  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-white text-charcoal">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <AppShell
          brand={store.brand}
          branches={store.branches}
          categories={store.categories}
          menuItems={store.menu}
          storeUpdatedAt={store.updatedAt}
          isAdminSurface={isAdminSurface}
          footer={<SiteFooter brand={store.brand} branches={store.branches} />}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
