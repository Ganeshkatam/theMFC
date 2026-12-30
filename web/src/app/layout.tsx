import type { Metadata } from "next";
import { headers } from "next/headers";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { readStoreSafe } from "@/lib/store";
import { AppShell } from "@/components/AppShell";
import { ServiceUnavailableView } from "@/components/feedback/ServiceUnavailableView";
import { SiteFooter } from "@/components/SiteFooter";
import { resolvePrimaryBranch, serializeJsonLd } from "@/lib/branchSelection";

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
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Manikanta Food Court (MFC) · Restaurant Dining, Pickup & Delivery",
    template: "%s | Manikanta Food Court (MFC)",
  },
  description:
    "Freshly prepared biryanis, curries, tandoori grills, Indo-Chinese favourites, and burgers in Thagarapuvalasa and Sangivalasa.",
  keywords: [
    "Manikanta Food Court",
    "MFC restaurant",
    "Thagarapuvalasa restaurant",
    "Bheemunipatnam biryani",
    "Sangivalasa food court",
    "Visakhapatnam biryani",
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const result = await readStoreSafe();

  if (!result.ok) {
    if (result.reason === "not-configured" && process.env.NODE_ENV !== "production") {
      console.warn("MFC_API_URL is not configured in environment.");
    }
    return (
      <html
        lang="en"
        className={`${jakarta.variable} ${playfair.variable} h-full antialiased`}
      >
        <body className="min-h-full bg-white text-[#241309]">
          <ServiceUnavailableView fullScreen />
        </body>
      </html>
    );
  }

  const store = result.data;
  const headerStore = await headers();
  const isAdminSurface = headerStore.get("x-mfc-surface") === "admin";
  const pathname = headerStore.get("x-mfc-pathname") || "";
  const isAuthRoute = ["/login", "/register", "/verify-email", "/reset-password"].some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  // Optional nonce hook for Phase 5 CSP pipeline (no header is emitted yet by proxy.ts).
  // When absent, React omits the nonce attribute and no CSP enforcement is active.
  const nonce = headerStore.get("x-nonce") || undefined;
  const primaryBranch = resolvePrimaryBranch(store.branches);
  const sameAs = [
    store.brand.socials?.youtube,
    store.brand.socials?.instagram,
    store.brand.socials?.facebook,
  ].filter((url): url is string => Boolean(url && url.trim()));

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: store.brand.name,
    legalName: store.brand.legalName,
    servesCuisine: ["Biryani", "North Indian", "Indo-Chinese", "Tandoori", "Burgers"],
    ...(primaryBranch?.address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: primaryBranch.address,
            ...(primaryBranch.pin ? { postalCode: primaryBranch.pin } : {}),
            addressCountry: "IN",
          },
        }
      : {}),
    ...(primaryBranch?.primaryPhone
      ? { telephone: primaryBranch.primaryPhone.replace(/\s+/g, "") }
      : {}),
    ...(store.brand.email ? { email: store.brand.email } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-white text-charcoal">
        <script
          nonce={nonce}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
        <AppShell
          brand={store.brand}
          branches={store.branches}
          categories={store.categories}
          menuItems={[]}
          storeUpdatedAt={store.updatedAt}
          isAdminSurface={isAdminSurface}
          footer={
            isAdminSurface || isAuthRoute ? null : (
              <SiteFooter brand={store.brand} branches={store.branches} />
            )
          }
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
