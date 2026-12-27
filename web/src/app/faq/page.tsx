import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { PolicyPageShell } from "@/components/policies/PolicyPageShell";
import { readStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "FAQs",
  description:
    "Frequently asked questions about ordering, delivery, pickup, Cash on Delivery, reservations, offers, and customer reviews at Manikanta Food Court (MFC).",
};

const LAST_UPDATED = "December 27, 2026";

interface FaqItem {
  q: string;
  a: React.ReactNode;
}

interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

export default async function FaqPage() {
  const store = await readStore();
  const { brand, branches, fulfillmentRules } = store;
  const flagship = branches[0];
  const deliveryKm = fulfillmentRules?.maxDeliveryRadiusKm;
  const codKm = fulfillmentRules?.maxCodRadiusKm;
  const pickupKm = fulfillmentRules?.maxPickupRadiusKm;
  const branchNames = branches.map((b) => b.shortName || b.name).join(" and ");

  const groups: FaqGroup[] = [
    {
      id: "ordering-payments",
      title: "Ordering & Payments",
      items: [
        {
          q: "How do I place an order on the MFC website?",
          a: (
            <>
              Browse our{" "}
              <Link href="/menu" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                menu
              </Link>
              , sign in to your account, add items to your cart, pick Pickup, Home Delivery, or
              Dine-in (via QR table menu), and complete checkout. Your cart is saved securely in
              your account on the MFC server so it stays synced across refreshes and devices.
            </>
          ),
        },
        {
          q: "What payment methods are accepted right now?",
          a: (
            <>
              In the current ordering version, <strong>delivery orders</strong> are paid via{" "}
              <strong>Cash on Delivery (COD)</strong> where eligible, and{" "}
              <strong>pickup and dine-in orders</strong> are paid at the counter{" "}
              (<strong>Pay at Counter</strong>). Online card or UPI prepayment through the website
              is not active yet.
            </>
          ),
        },
        {
          q: "Do I need an account to place an order?",
          a: (
            <>
              Yes. You need a signed-in customer account to complete checkout, track orders under{" "}
              <Link href="/orders" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                Orders
              </Link>
              , manage table reservations, and submit verified reviews.
            </>
          ),
        },
        {
          q: "Why does an item show as unavailable or have a different price for my branch?",
          a: (
            <>
              Menu availability and pricing can vary by branch and real-time kitchen stock.
              Always confirm the selected branch before placing your order; final availability and
              totals are validated by our server at checkout.
            </>
          ),
        },
      ],
    },
    {
      id: "delivery-pickup",
      title: "Delivery & Pickup",
      items: [
        {
          q: "Which branches are currently serving?",
          a: (
            <>
              {branchNames ? (
                <>
                  We currently operate from <strong>{branchNames}</strong>.{" "}
                </>
              ) : (
                "Visit our Locations page to see currently active branches. "
              )}
              View addresses, hours, live open/closed status, and directions on{" "}
              <Link href="/branches" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                Locations
              </Link>
              .
            </>
          ),
        },
        {
          q: "How far do you deliver, and where is Cash on Delivery available?",
          a: (
            <>
              Eligibility is checked automatically against your delivery location and the nearest
              participating branch at checkout
              {deliveryKm || codKm || pickupKm ? (
                <>
                  {" "}
                  (currently up to{" "}
                  {deliveryKm ? <strong>{deliveryKm} km</strong> : "the configured range"} for
                  delivery
                  {codKm ? (
                    <>
                      , <strong>{codKm} km</strong> for Cash on Delivery
                    </>
                  ) : null}
                  {pickupKm ? (
                    <>
                      , and <strong>{pickupKm} km</strong> for pickup selection
                    </>
                  ) : null}
                  )
                </>
              ) : null}
              . Individual branches may also have their own configured delivery radius. Read more in our{" "}
              <Link href="/delivery-policy" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                Delivery Policy
              </Link>
              .
            </>
          ),
        },
        {
          q: "How do I track my order after placing it?",
          a: (
            <>
              Open{" "}
              <Link href="/orders" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                Orders
              </Link>{" "}
              and select your order to see live status updates from submission through preparation,
              pickup handover, or delivery.
            </>
          ),
        },
      ],
    },
    {
      id: "dine-in-reservations",
      title: "Dine-in, QR Menu & Reservations",
      items: [
        {
          q: "How do table reservations work?",
          a: (
            <>
              Sign in and visit{" "}
              <Link href="/reservations" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                Reservations
              </Link>{" "}
              to choose a branch, date, time, party size, and available table. You will receive a
              reference code once booked, and you can cancel your reservation directly from that
              page if your plans change.
            </>
          ),
        },
        {
          q: "What is QR Ordering?",
          a: (
            <>
              When dining in at a participating MFC branch, scan the QR code on your table (or
              open{" "}
              <Link href="/qr" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                QR Menu
              </Link>
              ) to browse the menu for that branch and place a dine-in order directly to your
              table. Payment is completed at the counter.
            </>
          ),
        },
        {
          q: "What are your operating hours?",
          a: (
            <>
              {branches.length > 0 ? (
                <ul className="space-y-1">
                  {branches.map((b) => (
                    <li key={b.id}>
                      <strong>{b.shortName || b.name}:</strong> {b.hoursSummary}
                    </li>
                  ))}
                </ul>
              ) : (
                "Check our Locations page for up-to-date branch hours."
              )}
            </>
          ),
        },
      ],
    },
    {
      id: "offers-coupons",
      title: "Offers & Coupons",
      items: [
        {
          q: "Where can I see active offers and coupons?",
          a: (
            <>
              All currently active promotions are published on{" "}
              <Link href="/offers" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                Offers
              </Link>
              . Scheduled, paused, or expired offers are excluded automatically.
            </>
          ),
        },
        {
          q: "Can I combine multiple offers or coupons on one order?",
          a: (
            <>
              No. Offers cannot be stacked. Copying a coupon code does not apply it automatically
              — apply it during checkout, where our server verifies eligibility (branch, minimum
              order, usage limits, and validity period).
            </>
          ),
        },
      ],
    },
    {
      id: "account-support",
      title: "Account, Reviews & Support",
      items: [
        {
          q: "How do I cancel or change an order I just placed?",
          a: (
            <>
              Self-serve online order cancellation is not enabled after submission. Please call
              or message the preparing branch right away using the contact numbers on{" "}
              <Link href="/contact" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                Contact Us
              </Link>
              . See our{" "}
              <Link href="/refund-and-cancellation-policy" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                Refund and Cancellation Policy
              </Link>{" "}
              for details.
            </>
          ),
        },
        {
          q: "Who can leave a customer review?",
          a: (
            <>
              Reviews are strictly limited to authenticated customers with an eligible completed
              order, with one review per order. Submitted reviews are moderated before appearing
              publicly on the homepage.
            </>
          ),
        },
        {
          q: "I didn't receive my email verification or password reset link. What should I do?",
          a: (
            <>
              Check your Spam/Junk folder first. If it hasn&apos;t arrived, request a new link from
              the verification or password reset screen, or reach out via{" "}
              <Link href="/contact" className="font-semibold text-[#C2410C] underline-offset-2 hover:underline">
                Contact Us
              </Link>
              .
            </>
          ),
        },
      ],
    },
  ];

  const sectionLinks = groups.map((g) => ({ id: g.id, label: g.title }));

  return (
    <PolicyPageShell
      currentPath="/faq"
      eyebrow="Help Centre"
      title="Frequently Asked Questions"
      description="Straightforward answers about ordering, payments, delivery, reservations, offers, and your MFC account."
      lastUpdated={LAST_UPDATED}
      brand={brand}
      flagship={flagship}
      sectionLinks={sectionLinks}
    >
      {/* Mobile / compact jump pills for FAQ categories */}
      <nav
        aria-label="FAQ categories"
        className="no-scrollbar flex gap-2 overflow-x-auto overscroll-x-contain pb-1"
      >
        {groups.map((group) => (
          <a
            key={group.id}
            href={`#${group.id}`}
            className="inline-flex min-h-[36px] shrink-0 items-center whitespace-nowrap rounded-full border border-[#EEDEC9] bg-[#FCF6EA] px-3.5 text-xs font-semibold text-[#3D2E25] transition hover:border-[#D98249] hover:text-[#C2410C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            {group.title}
          </a>
        ))}
      </nav>

      {groups.map((group) => (
        <section
          key={group.id}
          id={group.id}
          aria-labelledby={`${group.id}-heading`}
          className="scroll-mt-24"
        >
          <h2
            id={`${group.id}-heading`}
            className="font-serif text-[24px] font-bold leading-tight text-[#241309] sm:text-[26px]"
          >
            {group.title}
          </h2>

          <div className="mt-3 divide-y divide-[#EFE1D2] rounded-2xl border border-[#EEDEC9] bg-white">
            {group.items.map((item) => (
              <details key={item.q} className="mfc-faq-item group">
                <summary className="mfc-faq-summary flex min-h-[52px] cursor-pointer items-center gap-3 px-4 py-3.5 text-left text-[15px] font-semibold text-[#241309] transition-colors hover:bg-[#FFF9F2] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-saffron sm:px-5">
                  <ChevronDown
                    className="mfc-faq-chevron h-4 w-4 shrink-0 text-[#D94F04]"
                    aria-hidden="true"
                  />
                  <span>{item.q}</span>
                </summary>
                <div className="px-4 pb-4 pl-11 text-[14.5px] leading-relaxed text-[#4E433A] sm:px-5 sm:pl-12">
                  {item.a}
                </div>
              </details>
            ))}
          </div>
        </section>
      ))}
    </PolicyPageShell>
  );
}
