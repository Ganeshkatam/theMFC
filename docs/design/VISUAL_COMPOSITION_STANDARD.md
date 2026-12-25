# MFC — Global Visual Composition & Section Transition Standard

## Scope

This specification applies to the entire MFC website and application.

It is not limited to the homepage.

All public-facing pages, customer interfaces, authentication screens, ordering flows, dashboards, administrative interfaces and future application modules must follow the same visual composition principles.

## 1. Core Design Philosophy

MFC must not look like a collection of disconnected rectangular sections or repetitive UI templates.

The entire application should feel like a cohesive, professionally designed product.

**Every interface must have its own visual identity while maintaining a consistent MFC brand language.**

## 2. Section and Container Boundaries

Avoid using straight horizontal boundaries as the default way to separate content.

Where visually appropriate, use:
- Organic image masks.
- Asymmetric compositions.
- Controlled image overlaps.
- Layered backgrounds.
- Editorial transitions.
- Architectural framing.
- Subtle background-color transitions.
- Carefully positioned visual elements.

These techniques must improve the composition rather than serve as decoration.

Important: Not every boundary needs a curve or overlap. Clean separation is acceptable when it is the best design decision.

## 3. Page-specific Visual Identity

Different pages must not reuse identical compositions merely for consistency.

| Interface | Visual direction |
|---|---|
| Homepage | Cinematic and editorial |
| Menu | Product-focused and structured |
| Product details | Photography-led and informative |
| Cart | Compact and transaction-focused |
| Checkout | Clear, trustworthy and minimal |
| Authentication | Focused and branded |
| Customer dashboard | Functional and organized |
| Admin dashboard | Information-dense and operational |
| Hero / Dining | Editorial, warm and atmospheric |
| Branch pages | Location and photography-led |

The appropriate composition depends on the user's task.

## 4. Global Brand Consistency

Maintain consistency through:
- MFC brand colors.
- Typography system.
- Design tokens.
- Button and interaction patterns.
- Iconography.
- Spacing rules.
- Accessibility standards.
- Responsive behavior.

Consistency must not mean identical layouts.

## 5. Strict Restrictions

DO NOT:
- Reuse the same wave pattern across unrelated pages.
- Force every section into rounded cards.
- Apply unnecessary decorative curves.
- Use arbitrary overlapping elements.
- Create excessive gradients or glass effects.
- Sacrifice content readability.
- Compromise responsive layouts for desktop aesthetics.
- Introduce decorative elements without a functional or compositional purpose.

## 6. Engineering Standards

Prefer CSS, SVG, pseudo-elements, masks and controlled positioning.

Requirements:
- Avoid unnecessary JavaScript.
- Prevent layout shifts.
- Prevent horizontal overflow.
- Maintain accessibility and contrast.
- Respect reduced-motion preferences.
- Preserve existing application functionality.
- Avoid expensive rendering effects.
- Keep design primitives reusable where genuinely appropriate.

## 7. Mandatory Design Workflow

Before modifying any existing page:

1. Inspect its current implementation.
2. Identify the page's purpose and user journey.
3. Understand the existing visual hierarchy.
4. Identify section boundaries and layout problems.
5. Propose a page-specific composition.
6. Create and review mockups where substantial visual changes are needed.
7. Obtain approval before implementing major redesigns.
8. Implement incrementally.
9. Validate desktop, tablet and mobile.
10. Verify existing functionality and accessibility.

Do not redesign the entire application in one operation.

Do not overwrite previously approved designs without authorization.

## 8. Existing Application Protection

This is a visual design standard, not permission to modify business logic.

Preserve:
- Authentication and authorization.
- Ordering and cart workflows.
- Payment integrations.
- Database relationships.
- Existing API contracts.
- Role-based access controls.
- Administrative operations.
- Existing routing and navigation.

Any required functional changes must be identified separately.

## 9. Definition of Done

The global design standard is satisfied when:

- Every page has an appropriate visual identity.
- Adjacent sections transition intentionally.
- Unnecessary repetitive layouts are eliminated.
- The overall MFC brand remains recognizable.
- Every interface remains usable and accessible.
- Responsive layouts are properly implemented.
- Existing application functionality remains intact.

## Final Principle

**One brand. Multiple visual identities. Purposeful compositions. Cohesive user experience.**

Apply this standard to all existing and future MFC interfaces.
