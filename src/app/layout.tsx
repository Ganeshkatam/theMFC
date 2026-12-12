import type { Metadata } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { readStore } from "@/lib/store";
import { AppShell } from "@/components/AppShell";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-dynamic";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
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
  const store = await readStore();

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
      className={`${cormorant.variable} ${jakarta.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-ivory text-espresso">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <AppShell
          brand={store.brand}
          branches={store.branches}
          footer={<SiteFooter brand={store.brand} branches={store.branches} />}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
