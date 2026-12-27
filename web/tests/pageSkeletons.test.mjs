import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.join(__dirname, "..", "src");

test("every primary storefront and auth route ships a dedicated loading.tsx", async () => {
  const routes = [
    "",
    "menu",
    "menu/[category]",
    "food-court",
    "search",
    "orders",
    "orders/[orderId]",
    "reservations",
    "account",
    "branches",
    "branches/[slug]",
    "offers",
    "gallery",
    "cart",
    "checkout",
    "contact",
    "faq",
    "our-legacy",
    "privacy-policy",
    "terms-and-conditions",
    "refund-and-cancellation-policy",
    "delivery-policy",
    "cookie-policy",
    "login",
    "register",
    "reset-password",
    "verify-email",
  ];
  for (const route of routes) {
    const file = path.join(WEB_SRC, "app", route, "loading.tsx");
    const exists = await fs.access(file).then(
      () => true,
      () => false
    );
    assert.equal(exists, true, `Missing loading.tsx for /${route}`);
  }
});

test("RouteTransitionLoader keeps blocking overlay only on auth routes and globals respect reduced motion", async () => {
  const loaderSrc = await fs.readFile(
    path.join(WEB_SRC, "components", "feedback", "RouteTransitionLoader.tsx"),
    "utf8"
  );
  assert.match(loaderSrc, /if \(variant === "auth"\)/);
  assert.match(loaderSrc, /fixed inset-x-0 top-0/);

  const cssSrc = await fs.readFile(path.join(WEB_SRC, "app", "globals.css"), "utf8");
  assert.match(cssSrc, /\.mfc-shimmer/);
  assert.match(cssSrc, /prefers-reduced-motion: no-preference/);
});
