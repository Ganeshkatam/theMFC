# Product Requirements Document — Manikanta Group Storefront

**Status:** Draft baseline  
**Repository:** Ganeshkatam/theMFC  
**Scope:** Public website and customer ordering experience  
**Admin UI redesign:** Out of scope

## 1. Product vision

Create one customer-facing digital storefront for Manikanta Group. Customers discover the group's businesses, browse each business's catalogue/menu, place orders online, and select delivery or store pickup where supported.

The platform should share discovery and commerce foundations while preserving each business's identity, catalogue structure and operational rules.

## 2. Confirmed scope and known businesses

- **CONFIRMED:** The storefront covers Manikanta Group businesses, not only the MFC website.
- **CONFIRMED:** Customers need online ordering.
- **CONFIRMED:** Delivery and store pickup are required fulfilment choices.
- **EXISTING CONTEXT:** Sri Manikanta Sweets & Bakery has https://www.srimanikantasweets.in/; its available information is incomplete and limited.
- **EXISTING CONTEXT:** MFC / Manikanta Food Court is another group business.
- **OPEN:** The complete business roster is unknown. Do not invent businesses, locations, products, prices, hours, policies or contact details.

## 3. Goals

1. Provide one group-level discovery entry point.
2. Give each business a distinct landing page and catalogue/menu.
3. Show accurate item availability and pricing status.
4. Make the fulfilling business/location explicit.
5. Support delivery and pickup only where operationally configured.
6. Provide reliable order confirmation and customer-safe status lookup.
7. Make future business onboarding primarily configuration/content work.

## 4. Non-goals

- Admin screen redesign.
- Unrelated third-party marketplace functionality.
- Assuming multiple businesses can be combined into one delivery or payment.
- Claiming online payment is already implemented.
- Inventing content, prices, promotions or operational promises.
- Replacing sub-brand identities with one generic MFC identity.

## 5. Public information architecture

**PROPOSED navigation:** Home, Our Businesses, business pages/catalogues, Search, Cart, Orders, Contact/Locations.

**PROPOSED page types:** group home; business landing page; category/listing; item detail/configuration; cart; checkout; confirmation; order status; contact/location/policy pages populated only with verified information.

## 6. Functional requirements

| ID | Requirement | Priority | Baseline |
|---|---|---:|---|
| FR-01 | Group home and business directory | P0 | PROPOSED |
| FR-02 | Distinct business landing pages/catalogues | P0 | PROPOSED |
| FR-03 | Browse categories and item details | P0 | OBSERVED partly; verify end-to-end |
| FR-04 | Catalogue search | P1 | Search route observed; verify behavior |
| FR-05 | Add/update/remove cart lines | P0 | Cart route/module observed; verify |
| FR-06 | Associate order lines with business and location | P0 | Branch-based order path observed; multi-business behavior unknown |
| FR-07 | Delivery where supported | P0 | Delivery accepted by API path |
| FR-08 | Pickup where supported | P0 | API currently treats non-delivery as pickup |
| FR-09 | Validate customer and delivery details | P0 | Basic server validation observed |
| FR-10 | Server-authoritative price and availability | P0 | Server menu lookup observed; harden |
| FR-11 | Durable order reference and confirmation | P0 | Order creation response observed |
| FR-12 | Customer-safe order status lookup | P0 | Public lookup route observed; privacy review needed |
| FR-13 | Online payment | P0 for paid checkout | OPEN; not observed in inspected POST /orders path |
| FR-14 | Delivery serviceability, fee and estimate | P0 for delivery launch | OPEN |
| FR-15 | Verified pickup location, hours and instructions | P0 for pickup launch | OPEN |
| FR-16 | Loading/empty/unavailable/error states | P0 | Verify |
| FR-17 | Preserve individual business identity | P0 | PROPOSED |
| FR-18 | Mobile/tablet/desktop usability | P0 | Verify |

## 7. Commerce invariants

1. Server/database is authoritative for prices, availability, taxes, discounts and fulfilment charges.
2. Persist immutable order-line snapshots: accepted name, options, unit amount, quantity and business/location.
3. Unlisted/unconfirmed rates must not become a misleading payable total. Existing API has an unlisted-rate concept; checkout policy is OPEN.
4. Reject items that become unavailable before submission.
5. Delivery and pickup have separate required data and validation.
6. Every order belongs to a real business and fulfilment location.
7. Cross-business cart behavior is OPEN. Do not silently promise consolidated checkout/fulfilment.
8. Separate order placement from payment settlement.

## 8. Brand and content

The parent storefront communicates Manikanta Group. Each business retains its actual logo, voice, imagery and identity. MFC yellow/magenta/blue should remain MFC-specific unless approved group-wide. Sri Manikanta Sweets & Bakery must not be forced into MFC styling. A neutral parent system may be explored, but palette/type choices remain OPEN until real brand assets are reviewed. Verify all product claims, images, allergens, prices, hours and policies with the business.

## 9. Quality requirements

- Semantic, keyboard-operable and responsive UI with visible focus and accessible form errors.
- Strong contrast and status indicators that do not rely on colour alone.
- Optimized imagery and stable layout dimensions.
- Public business/catalogue content indexable where appropriate.
- No customer PII in URLs, public markup, analytics events or client logs.

## 10. First-release acceptance criteria

- Customer can discover a participating business and browse verified catalogue content.
- Customer can add eligible items and adjust quantities.
- Checkout offers only fulfilment options enabled for the selected business/location.
- Delivery requires server-side serviceability validation before showing a final delivery total.
- Pickup shows verified location and collection instructions.
- Server validates item IDs, quantities, options, availability and price at placement.
- Successful submission returns a durable unique reference.
- Order lookup reveals only data the requester is authorized to see.
- Retry, timeout, duplicate-submit and unavailable-item paths do not create inconsistent/duplicate orders.
- Mobile, desktop and accessibility checks pass.

See [open decisions](../decisions/OPEN_DECISIONS.md) for launch-blocking inputs.
