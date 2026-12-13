# Open Product and Architecture Decisions

Unconfirmed decisions must not be treated as approved.

| ID | Decision | Status | Why it matters / input required |
|---|---|---|---|
| D-01 | Complete Manikanta Group business roster | **DECIDED: Single MFC business (3 branches)** | Unified MFC business across Thagarapuvalasa, Sangivalasa, and Pydibhimavaram branches (multi-business marketplace deferred). |
| D-02 | Parent/sub-brand hierarchy and visual system | OPEN | Parent and business logos, approved colours/fonts |
| D-03 | Include Sri Manikanta Sweets & Bakery in first release | OPEN | Confirm launch scope and content source of truth |
| D-04 | Business/location roster | OPEN | Verified addresses, phones, hours and service modes |
| D-05 | Branch mixing within village? | **DECIDED: same-village cross-business allowed** | Businesses and branches may be combined only when every participating location has the same canonical village ID; cross-village carts prohibited. |
| D-06 | Combined checkout settlement model | OPEN | Separate vs unified payment/refund responsibility |
| D-07 | Payment provider and methods | **DECIDED: Cash / UPI at pickup or delivery first** | Online payment gateway integration deferred to Gate 4. |
| D-08 | Cash on delivery/pay-at-pickup allowed? | **DECIDED: Yes (default for Gate 1–3)** | Cash or UPI collected at pickup counter or delivery. |
| D-09 | Merchant of record and invoice issuer | OPEN | Tax/payment responsibility |
| D-10 | Delivery operating model | OPEN | Own/partner delivery, zones, hours, exceptions |
| D-11 | Delivery fees, minimum and estimates | OPEN | Rules per business/location |
| D-12 | Pickup timing | OPEN | Immediate/scheduled, slots, lead time, capacity |
| D-13 | Catalogue source of truth & pricing | **DECIDED: PostgreSQL + Global base prices with branch overrides** | Products have a global base price with optional per-branch price overrides. |
| D-14 | Unlisted price behavior | OPEN | Block checkout, quote request or approved alternative |
| D-15 | Customer identity | **DECIDED: Guest checkout first + optional accounts later** | Guest checkout allowed for initial release; customer accounts optional later. |
| D-16 | Order acceptance/status meanings | OPEN | System placement vs business acceptance |
| D-17 | Cancellation, modification and refunds | OPEN | Approved policy per business/payment method |
| D-18 | Customer notification channels | OPEN | SMS/email/WhatsApp, consent and event list |
| D-19 | Catering journey | OPEN | Enquiry/quote vs fixed price online order |
| D-20 | Promotions, coupons, loyalty, gift cards | OPEN | First release or later |
| D-21 | Languages/accessibility target | OPEN | English/Telugu/other and standard |
| D-22 | Address/serviceability method | OPEN | Pincode, zone polygon, manual review or provider |
| D-23 | Secure public order access | OPEN | Authenticated ownership vs signed expiring link |

## Minimum production checkout decisions
D-04, D-05, D-07 through D-17 and D-23 must be resolved or explicitly deferred behind safe launch behavior.
