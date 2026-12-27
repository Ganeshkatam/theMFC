/**
 * Canonical version-controlled legal policy definitions for Manikanta Food Court (MFC).
 *
 * Scope boundary: Restaurant operations only (Thagarapuvalasa and Sangivalasa branches,
 * delivery, pickup, dine-in, reservations, and online ordering).
 * Must NEVER reference deferred sweets, bakery, or catering lines.
 *
 * Dynamic contact placeholders are resolved from authoritative store data at render time:
 *   {{support_email}}, {{support_phone}}, {{business_address}}
 */

export const LEGAL_POLICY_SLUGS = [
  "privacy-policy",
  "terms-and-conditions",
  "refund-and-cancellation-policy",
  "delivery-policy",
  "cookie-policy",
];

export const REGISTRATION_POLICY_SLUGS = [
  "privacy-policy",
  "terms-and-conditions",
];

export const CHECKOUT_POLICY_SLUGS_BASE = [
  "terms-and-conditions",
  "refund-and-cancellation-policy",
];

const DEFAULT_VERSION = "1.0.0";
const DEFAULT_DATE = "2026-12-27";

export const DEFAULT_LEGAL_POLICIES = [
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    eyebrow: "Legal & Privacy",
    summary:
      "How Manikanta Food Court (MFC) collects, uses, stores, and protects personal information when customers access our website or use our restaurant services.",
    version: DEFAULT_VERSION,
    effectiveDate: DEFAULT_DATE,
    lastUpdated: DEFAULT_DATE,
    published: true,
    sections: [
      {
        id: "intro",
        heading: "Overview",
        paragraphs: [
          'This Privacy Policy explains how Manikanta Food Court ("MFC", "we", "our" or "us") collects, uses, stores and protects personal information when customers access our website or use our restaurant services across our Thagarapuvalasa and Sangivalasa branches.',
        ],
      },
      {
        id: "information-we-collect",
        heading: "1. Information We Collect",
        paragraphs: ["Depending on how you use our services, we may collect:"],
        bullets: [
          {
            label: "Account information:",
            text: "Name, email address, phone number and authentication details.",
          },
          {
            label: "Order information:",
            text: "Items ordered, order history, fulfilment method and order instructions.",
          },
          {
            label: "Delivery information:",
            text: "Delivery address and relevant location details.",
          },
          {
            label: "Reservation information:",
            text: "Reservation date, time, party size and contact details.",
          },
          {
            label: "Payment information:",
            text: "Payment status, transaction references and related records. Where online payment options are offered in future, payment credentials may be processed by authorised payment providers.",
          },
          {
            label: "Technical information:",
            text: "Device, browser, IP address, security logs and website usage information.",
          },
        ],
      },
      {
        id: "how-we-use",
        heading: "2. How We Use Information",
        paragraphs: ["We use personal information to:"],
        bullets: [
          { text: "Create and manage customer accounts." },
          { text: "Process and fulfil food orders." },
          { text: "Coordinate delivery, pickup and dine-in services." },
          { text: "Manage table reservations." },
          { text: "Process applicable payments and refunds." },
          { text: "Respond to customer enquiries and complaints." },
          { text: "Prevent fraud and protect account security." },
          { text: "Meet applicable legal and regulatory obligations." },
          { text: "Improve website reliability and service quality." },
        ],
      },
      {
        id: "sharing",
        heading: "3. Sharing of Information",
        paragraphs: [
          "We may share relevant information with service providers when necessary to operate our services, including delivery-related service providers, hosting providers, email delivery providers and technical infrastructure providers.",
          "We do not sell personal information to third parties.",
        ],
      },
      {
        id: "data-security",
        heading: "4. Data Security",
        paragraphs: [
          "We use appropriate technical and organisational safeguards to protect personal information. However, no internet-based system can guarantee absolute security.",
          "Customers are responsible for keeping their account credentials confidential.",
        ],
      },
      {
        id: "data-retention",
        heading: "5. Data Retention",
        paragraphs: [
          "We retain personal information for as long as necessary to provide our services, maintain business records, resolve disputes and comply with applicable legal requirements.",
        ],
      },
      {
        id: "your-rights",
        heading: "6. Your Rights",
        paragraphs: [
          "Subject to applicable law, you may request access to, correction of or deletion of your personal information. Certain records may need to be retained where legally required or necessary for legitimate business purposes.",
        ],
      },
      {
        id: "cookies",
        heading: "7. Cookies and Technical Data",
        paragraphs: [
          "Our website may use cookies and similar technologies for essential functionality, security and website performance. Refer to our Cookie Policy for further information.",
        ],
      },
      {
        id: "children",
        heading: "8. Children's Privacy",
        paragraphs: [
          "Our online ordering services are intended for individuals who can legally enter into the relevant transactions. We do not knowingly collect personal information from children in violation of applicable law.",
        ],
      },
      {
        id: "policy-changes",
        heading: "9. Policy Changes",
        paragraphs: [
          "We may update this Privacy Policy when our services, practices or legal requirements change. The latest version and its effective date will be published on this page.",
        ],
      },
      {
        id: "contact",
        heading: "10. Contact",
        paragraphs: ["For privacy-related questions or requests:"],
        bullets: [
          { label: "Business:", text: "Manikanta Food Court" },
          { label: "Email:", text: "{{support_email}}" },
          { label: "Address:", text: "{{business_address}}" },
        ],
      },
    ],
  },
  {
    slug: "terms-and-conditions",
    title: "Terms and Conditions",
    eyebrow: "Legal",
    summary:
      "Terms governing website usage, customer accounts, online ordering, delivery, pickup, dine-in, table reservations, and offers at Manikanta Food Court (MFC).",
    version: DEFAULT_VERSION,
    effectiveDate: DEFAULT_DATE,
    lastUpdated: DEFAULT_DATE,
    published: true,
    sections: [
      {
        id: "using-website",
        heading: "1. Website Usage",
        paragraphs: [
          "By accessing or using the Manikanta Food Court (MFC) website, you agree to these Terms and Conditions and our Privacy Policy. These terms apply to restaurant services offered at our Thagarapuvalasa and Sangivalasa branches, including online ordering, delivery, pickup, dine-in, QR menu ordering and table reservations.",
        ],
      },
      {
        id: "account-responsibilities",
        heading: "2. Account Responsibilities",
        paragraphs: [
          "You must provide accurate and current information when creating an account, placing orders or reserving tables. You are responsible for maintaining the confidentiality of your account credentials and for activity under your account.",
          "You must not misuse the website, interfere with its security, or attempt to bypass authentication, pricing, offer validation or rate limits.",
        ],
      },
      {
        id: "menu-pricing",
        heading: "3. Menu, Pricing and Availability",
        paragraphs: [
          "Menu items, descriptions, prices and availability may vary by branch and are subject to real-time kitchen stock. Final prices, taxes, applicable charges, offer discounts and order eligibility are verified server-side at checkout.",
        ],
      },
      {
        id: "ordering-fulfilment",
        heading: "4. Ordering and Fulfilment",
        bullets: [
          {
            label: "Fulfilment modes:",
            text: "Online ordering supports delivery, pickup and dine-in (via table QR menu) at participating branches.",
          },
          {
            label: "Payment methods:",
            text: "Current ordering supports Cash on Delivery (where eligible) for delivery orders and Pay at Counter for pickup and dine-in orders.",
          },
          {
            label: "Order acceptance:",
            text: "Submitting an order sends a request to the assigned branch, which may accept or decline it based on availability, serviceability or operating hours.",
          },
        ],
      },
      {
        id: "offers-coupons",
        heading: "5. Offers and Coupons",
        bullets: [
          { text: "Promotional offers apply only during their published validity period and eligibility rules." },
          { text: "Only one offer or coupon may be applied per order unless expressly stated otherwise." },
          { text: "Copying a coupon code does not apply it; eligibility is verified at checkout." },
        ],
      },
      {
        id: "reservations-reviews",
        heading: "6. Reservations and Customer Reviews",
        bullets: [
          {
            label: "Reservations:",
            text: "Table reservations depend on branch seating capacity and operating hours. Customers may cancel active reservations through the Reservations page.",
          },
          {
            label: "Reviews:",
            text: "Customer reviews must relate to eligible completed orders and may be moderated before publication. Abusive, unlawful or misleading content may be declined or hidden.",
          },
        ],
      },
      {
        id: "governing-changes",
        heading: "7. Changes and Governing Law",
        paragraphs: [
          "MFC may update these Terms and Conditions as restaurant services or legal requirements evolve. The latest version and effective date will be published on this page. Applicable Indian law governs use of this website and restaurant orders.",
        ],
      },
      {
        id: "contact",
        heading: "8. Contact",
        bullets: [
          { label: "Business:", text: "Manikanta Food Court" },
          { label: "Email:", text: "{{support_email}}" },
          { label: "Phone:", text: "{{support_phone}}" },
        ],
      },
    ],
  },
  {
    slug: "refund-and-cancellation-policy",
    title: "Refund and Cancellation Policy",
    eyebrow: "Orders & Policies",
    summary:
      "How cancellations, refund requests, payment failures, and order issues are handled for orders placed through Manikanta Food Court.",
    version: DEFAULT_VERSION,
    effectiveDate: DEFAULT_DATE,
    lastUpdated: DEFAULT_DATE,
    published: true,
    sections: [
      {
        id: "intro",
        heading: "Overview",
        paragraphs: [
          "This policy explains how cancellations and refund requests are handled for orders placed through Manikanta Food Court.",
        ],
      },
      {
        id: "order-cancellation",
        heading: "1. Order Cancellation Requests",
        paragraphs: [
          "Customers should contact MFC as soon as possible if they need to cancel an order.",
          "Cancellation may depend on the order's current preparation and fulfilment status. An order that has already entered preparation or has been dispatched may not be eligible for cancellation.",
          "Submitting a cancellation request does not automatically mean that the order has been cancelled.",
        ],
      },
      {
        id: "when-refund-considered",
        heading: "2. When a Refund May Be Considered",
        paragraphs: ["A refund may be considered in situations such as:"],
        bullets: [
          { text: "An order is cancelled and the applicable cancellation conditions permit a refund." },
          { text: "Payment is successfully collected but the order is not accepted." },
          { text: "The same order is charged more than once." },
          { text: "MFC is unable to fulfil an accepted order." },
          { text: "A verified payment or fulfilment issue warrants a refund." },
        ],
      },
      {
        id: "incorrect-missing",
        heading: "3. Incorrect or Missing Items",
        paragraphs: [
          "Customers should report incorrect or missing items promptly through the official support channel.",
          "Provide the order reference and a description of the issue so that MFC can investigate.",
        ],
      },
      {
        id: "refund-processing",
        heading: "4. Refund Processing",
        paragraphs: [
          "Approved refunds will be initiated through the applicable payment method or payment provider process.",
          "The time taken for the refund to appear in the customer's account may depend on the payment provider and banking institution.",
        ],
      },
      {
        id: "payment-failures",
        heading: "5. Payment Failures",
        paragraphs: [
          "If an amount is debited but the order is not confirmed, customers should contact MFC with the transaction reference.",
          "Where a payment is confirmed as unsuccessful or duplicated, the matter will be reviewed for appropriate resolution.",
        ],
      },
      {
        id: "non-refundable",
        heading: "6. Non-Refundable Situations",
        paragraphs: ["Refunds may not be available for:"],
        bullets: [
          { text: "Orders correctly fulfilled according to the confirmed order." },
          { text: "Customer cancellation requests made after preparation or dispatch where cancellation is no longer possible." },
          { text: "Issues caused by incorrect customer-provided delivery information, where fulfilment was otherwise properly attempted." },
        ],
      },
      {
        id: "non-refundable-note",
        heading: "Consumer Rights",
        paragraphs: [
          "These conditions do not restrict any rights available to customers under applicable law.",
        ],
      },
      {
        id: "how-to-request",
        heading: "7. How to Request Assistance",
        paragraphs: [
          "Include your order ID, registered contact information and relevant payment reference.",
        ],
        bullets: [
          { label: "Email:", text: "{{support_email}}" },
          { label: "Phone:", text: "{{support_phone}}" },
        ],
      },
      {
        id: "policy-changes",
        heading: "8. Policy Changes",
        paragraphs: [
          "MFC may update this policy when operational or legal requirements change. The current version will be published on this page.",
        ],
      },
    ],
  },
  {
    slug: "delivery-policy",
    title: "Delivery Policy",
    eyebrow: "Orders & Policies",
    summary:
      "Delivery coverage across Thagarapuvalasa and Sangivalasa, estimated delivery times, charges, and fulfilment conditions for Manikanta Food Court orders.",
    version: DEFAULT_VERSION,
    effectiveDate: DEFAULT_DATE,
    lastUpdated: DEFAULT_DATE,
    published: true,
    sections: [
      {
        id: "intro",
        heading: "Overview",
        paragraphs: [
          "This policy explains the delivery conditions applicable to orders placed with Manikanta Food Court.",
        ],
      },
      {
        id: "delivery-availability",
        heading: "1. Delivery Availability",
        paragraphs: [
          "Delivery is available only in supported service areas.",
          "MFC currently operates participating restaurant branches at:",
        ],
        bullets: [
          { text: "Thagarapuvalasa." },
          { text: "Sangivalasa." },
        ],
      },
      {
        id: "branch-assignment",
        heading: "Branch Serviceability",
        paragraphs: [
          "The available delivery branch and serviceability are determined during the ordering process.",
        ],
      },
      {
        id: "delivery-address",
        heading: "2. Delivery Address",
        paragraphs: [
          "Customers must provide an accurate and complete delivery address, including relevant landmarks and contact information.",
          "MFC may be unable to complete delivery where the supplied address is incorrect, inaccessible or outside the supported delivery area.",
        ],
      },
      {
        id: "delivery-estimates",
        heading: "3. Delivery Estimates",
        paragraphs: [
          "Any delivery time displayed on the website is an estimate, not a guaranteed arrival time.",
          "Actual delivery may be affected by:",
        ],
        bullets: [
          { text: "Order volume." },
          { text: "Food preparation time." },
          { text: "Traffic and road conditions." },
          { text: "Weather." },
          { text: "Delivery availability." },
          { text: "Other circumstances outside reasonable operational control." },
        ],
      },
      {
        id: "delivery-charges",
        heading: "4. Delivery Charges",
        paragraphs: [
          "Applicable delivery charges, if any, will be displayed before the customer confirms the order.",
        ],
      },
      {
        id: "receiving-order",
        heading: "5. Receiving an Order",
        paragraphs: [
          "Customers should remain available at the delivery address and provide accurate contact information.",
          "Where delivery cannot be completed because the customer is unavailable or the address is incorrect, MFC may contact the customer to determine whether another arrangement is possible.",
        ],
      },
      {
        id: "order-issues",
        heading: "6. Order Issues",
        paragraphs: [
          "Customers should report missing, incorrect or damaged orders promptly through the official support channel.",
          "Include the order ID and relevant details.",
        ],
      },
      {
        id: "delivery-restrictions",
        heading: "7. Delivery Restrictions",
        paragraphs: [
          "MFC reserves the right to decline delivery where the location is outside the supported service area or fulfilment is not reasonably possible.",
        ],
      },
      {
        id: "contact",
        heading: "8. Contact",
        bullets: [
          { label: "Email:", text: "{{support_email}}" },
          { label: "Phone:", text: "{{support_phone}}" },
        ],
      },
    ],
  },
  {
    slug: "cookie-policy",
    title: "Cookie Policy",
    eyebrow: "Legal & Privacy",
    summary:
      "How the Manikanta Food Court website uses essential cookies and similar browser storage technologies.",
    version: DEFAULT_VERSION,
    effectiveDate: DEFAULT_DATE,
    lastUpdated: DEFAULT_DATE,
    published: true,
    sections: [
      {
        id: "intro",
        heading: "Overview",
        paragraphs: [
          "This Cookie Policy explains how the Manikanta Food Court website may use cookies and similar technologies.",
        ],
      },
      {
        id: "what-are-cookies",
        heading: "1. What Are Cookies?",
        paragraphs: [
          "Cookies are small data files stored by a browser when a user visits a website. They can support website functionality, security and user preferences.",
        ],
      },
      {
        id: "how-we-use-cookies",
        heading: "2. How We May Use Cookies",
        paragraphs: ["MFC may use cookies or similar technologies for:"],
        bullets: [
          {
            label: "Essential functionality:",
            text: "Supporting login sessions, account security and website operation.",
          },
          {
            label: "Preferences:",
            text: "Remembering selected website settings where applicable.",
          },
          {
            label: "Security:",
            text: "Helping detect suspicious activity and protect website services.",
          },
          {
            label: "Performance:",
            text: "Understanding technical issues and improving website reliability.",
          },
        ],
      },
      {
        id: "storage-details",
        heading: "Active Website Storage",
        paragraphs: [
          "The current MFC customer website uses the following essential cookies and browser storage entries:",
        ],
        table: {
          headers: ["Name / Area", "Type", "Purpose"],
          rows: [
            [
              "mfc_customer_session",
              "Essential Cookie",
              "Keeps you signed in securely across pages and validates customer actions.",
            ],
            [
              "mfc_customer_csrf",
              "Local Storage",
              "Shares your CSRF security token across open tabs for authenticated requests.",
            ],
            [
              "mfc_cookie_consent_v1",
              "Local Storage",
              "Remembers your choice on the cookies and local storage notice.",
            ],
            [
              "mfc_checkout_draft_v1",
              "Session Storage",
              "Temporarily preserves non-sensitive checkout form fields (name, phone, address, instructions, coupon code) in the current tab so a page reload does not clear what you typed. Cart items themselves are stored server-side in your MFC account.",
            ],
            [
              "mfc_customer_location_v1",
              "Local Storage",
              "Remembers your chosen area or location for branch and delivery eligibility checks.",
            ],
            [
              "mfc_favorites_v1",
              "Local Storage",
              "Remembers menu items you saved as favourites on this device.",
            ],
            [
              "Push notification token queue",
              "Local Storage (optional)",
              "Used only if you enable browser notifications so tokens can be safely cleaned up when disabled.",
            ],
          ],
        },
      },
      {
        id: "third-party",
        heading: "3. Third-Party Technologies",
        paragraphs: [
          "Certain services used by the website, such as payment or infrastructure providers, may use their own technical storage or similar technologies. Their practices are governed by their respective policies.",
        ],
      },
      {
        id: "managing-cookies",
        heading: "4. Managing Cookies",
        paragraphs: [
          "Customers can manage or delete cookies through their browser settings.",
          "Disabling essential cookies may affect login, account security or other website functionality.",
          "Where consent is required by applicable law, MFC will provide the appropriate consent mechanism.",
        ],
      },
      {
        id: "policy-changes",
        heading: "5. Changes to This Policy",
        paragraphs: [
          "We may update this policy as website technologies and legal requirements change.",
        ],
      },
      {
        id: "contact",
        heading: "6. Contact",
        bullets: [
          { label: "Business:", text: "Manikanta Food Court" },
          { label: "Email:", text: "{{support_email}}" },
        ],
      },
    ],
  },
];

export function isValidLegalPolicySlug(slug) {
  return LEGAL_POLICY_SLUGS.includes(String(slug || "").trim());
}

export function getDefaultPolicyBySlug(slug) {
  return DEFAULT_LEGAL_POLICIES.find((p) => p.slug === slug) ?? null;
}

export function validatePolicyPublishInput(body) {
  const errors = [];
  const version = String(body?.version ?? "").trim();
  const title = String(body?.title ?? "").trim();
  const eyebrow = String(body?.eyebrow ?? "Legal").trim();
  const summary = String(body?.summary ?? "").trim();
  const effectiveDate = String(body?.effectiveDate ?? "").trim();
  const lastUpdated = String(body?.lastUpdated ?? effectiveDate).trim();
  const changeNote = String(body?.changeNote ?? "").trim().slice(0, 300);
  const sections = body?.sections;

  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    errors.push("version must use semantic versioning (e.g., 1.0.1).");
  }
  if (title.length < 3 || title.length > 120) {
    errors.push("title must be between 3 and 120 characters.");
  }
  if (eyebrow.length < 2 || eyebrow.length > 40) {
    errors.push("eyebrow must be between 2 and 40 characters.");
  }
  if (summary.length < 10 || summary.length > 400) {
    errors.push("summary must be between 10 and 400 characters.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
    errors.push("effectiveDate must use YYYY-MM-DD format.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lastUpdated)) {
    errors.push("lastUpdated must use YYYY-MM-DD format.");
  }
  if (!Array.isArray(sections) || sections.length === 0) {
    errors.push("sections must be a non-empty array.");
  } else {
    for (const [idx, sec] of sections.entries()) {
      if (!sec || typeof sec !== "object") {
        errors.push(`sections[${idx}] must be an object.`);
        continue;
      }
      if (!String(sec.id ?? "").trim() || !String(sec.heading ?? "").trim()) {
        errors.push(`sections[${idx}] must include id and heading.`);
      }
    }
  }

  return errors.length > 0
    ? { ok: false, errors }
    : {
        ok: true,
        value: {
          version,
          title,
          eyebrow,
          summary,
          effectiveDate,
          lastUpdated,
          changeNote: changeNote || null,
          sections,
          published: body?.published !== false,
        },
      };
}
