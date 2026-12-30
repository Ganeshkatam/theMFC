import { test, expect, type Page } from "@playwright/test";

const API_BASE =
  process.env.NEXT_PUBLIC_MFC_API_URL ||
  process.env.MFC_API_URL ||
  "http://127.0.0.1:4110";
const E2E_CUSTOMER_EMAIL = process.env.E2E_CUSTOMER_EMAIL || "";
const E2E_CUSTOMER_PASSWORD = process.env.E2E_CUSTOMER_PASSWORD || "";
const E2E_QR_BRANCH = process.env.E2E_QR_BRANCH || "thagarapuvalasa";
const E2E_QR_TABLE = process.env.E2E_QR_TABLE || "T1";

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - document.documentElement.clientWidth;
  });
  expect(overflow, `Expected no horizontal overflow, got ${overflow}px`).toBeLessThanOrEqual(2);
}

test.describe("MFC Customer Web — Phase 5 Release Certification", () => {
  test("Homepage renders DB-driven categories & combos with no maroon or deferred categories", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    const unexpectedResponses: string[] = [];
    page.on("response", (res) => {
      if (res.status() === 401 && /\/customer\/(auth\/me|cart)/.test(res.url())) {
        return;
      }
      if (res.status() >= 400 && !/favicon/i.test(res.url())) {
        unexpectedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("header")).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Pick Your Mood bento renders spotlight + scrollable 2-row grid of DB-ordered categories
    const categoriesSection = page.locator("#categories");
    await expect(categoriesSection).toBeVisible();
    await expect(categoriesSection.getByRole("link", { name: /Biryani/i }).first()).toBeVisible();
    await expect(categoriesSection.getByRole("region", { name: /Scrollable menu categories/i })).toBeVisible();
    await expect(categoriesSection.getByRole("link", { name: /View Full\s*Menu/i })).toBeVisible();
    await expect(categoriesSection.getByRole("link", { name: /Burgers/i }).first()).toBeVisible();

    // Deferred V1 categories must never appear in primary nav
    const navText = (await page.locator("header").innerText()).toLowerCase();
    for (const deferred of ["sweets", "namkeen", "bakery", "cakes", "pastries", "mocktails", "milkshakes"]) {
      expect(navText).not.toContain(deferred);
    }

    // Chef combos section uses canonical dark charcoal (NOT legacy #4A0E14 maroon rgb(74, 14, 20))
    const combosSection = page.locator("#combos");
    await expect(combosSection).toBeVisible();
    const bg = await combosSection.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe("rgb(74, 14, 20)");

    // Filter out benign external/offline warnings and expected unauthenticated /customer/auth/me 401
    const realErrors = consoleErrors.filter(
      (e) =>
        !/favicon|ERR_NAME_NOT_RESOLVED|firebase|fonts\.googleapis|status of 401 \(Unauthorized\)/i.test(
          e
        )
    );
    expect(realErrors).toEqual([]);
    expect(unexpectedResponses).toEqual([]);
  });

  test("Menu discovery enforces V1 category allowlist and blocks deferred routes", async ({
    page,
  }) => {
    await page.goto("/menu", { waitUntil: "domcontentloaded" });
    await assertNoHorizontalOverflow(page);
    await expect(page.getByText(/Biryani/i).first()).toBeVisible();

    await page.goto("/menu/biryani", { waitUntil: "domcontentloaded" });
    await assertNoHorizontalOverflow(page);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/biryani/i);

    // Next.js App Router streams notFound() for dynamic routes; verify real 404 UI renders
    await page.goto("/menu/sweets", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/page not found/i);
    await expect(page.locator("main").getByText("404").first()).toBeVisible();
  });

  test("Unauthenticated checkout redirects to sign-in with return URL and /qr validates branch scope", async ({
    page,
  }) => {
    await page.goto("/checkout", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login\?next=%2Fcheckout/);
    await assertNoHorizontalOverflow(page);

    // Valid V1 branch QR entry preserves table & branch context
    await page.goto(`/qr?branch=${E2E_QR_BRANCH}&table=${E2E_QR_TABLE}`, {
      waitUntil: "domcontentloaded",
    });
    await assertNoHorizontalOverflow(page);
    const bodyText = await page.locator("main").innerText();
    expect(bodyText).toMatch(new RegExp(E2E_QR_TABLE, "i"));
    expect(bodyText).not.toMatch(/could not be verified/i);

    // Excluded branch QR entry must fail closed (never offer checkout)
    await page.goto("/qr/legacy-branch?table=T1", { waitUntil: "domcontentloaded" });
    const excludedText = await page.locator("main").innerText();
    expect(excludedText).toMatch(/not available|excluded|unavailable|not found/i);
  });

  test("Reservations route and /manager portal render cleanly", async ({ page }) => {
    await page.goto("/reservations", { waitUntil: "domcontentloaded" });
    await assertNoHorizontalOverflow(page);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/reservation|table/i);

    // Next.js 16 streams redirect() on dynamic routes; verify either 307/308, redirect payload, or fallback card
    const resp = await page.request.get("/manager", { maxRedirects: 0 });
    expect([200, 307, 308]).toContain(resp.status());
    if (resp.status() === 200) {
      const html = await resp.text();
      if (/NEXT_REDIRECT|http-equiv="refresh"/i.test(html)) {
        expect(html).toMatch(/https?:\/\//i);
      } else {
        await page.goto("/manager", { waitUntil: "load" });
        await assertNoHorizontalOverflow(page);
        await expect(page.getByText(/MFC Admin/i).first()).toBeVisible();
      }
    } else {
      const location = resp.headers()["location"] || "";
      expect(location).toMatch(/^https?:\/\//);
    }
  });

  test("Reservations dropdowns support keyboard navigation, focus return, and no clipping", async ({
    page,
  }) => {
    const requestedDurations: string[] = [];
    const mockTables = [
      {
        id: "tbl_gf_1",
        tableCode: "G1",
        label: "Window Booth",
        capacity: 4,
        section: "Ground Floor",
        floorOrder: 1,
        posX: 25,
        posY: 40,
        status: "available",
      },
      {
        id: "tbl_ff_1",
        tableCode: "F1",
        label: "Balcony Table",
        capacity: 4,
        section: "First Floor",
        floorOrder: 2,
        posX: 60,
        posY: 45,
        status: "available",
      },
      {
        id: "tbl_gp_1",
        tableCode: "P1",
        label: "Garden Corner",
        capacity: 6,
        section: "Garden Patio",
        floorOrder: 3,
        posX: 80,
        posY: 65,
        status: "available",
      },
    ];

    await page.route("**/reservations/availability*", async (route) => {
      const url = new URL(route.request().url());
      requestedDurations.push(url.searchParams.get("durationMinutes") || "");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          available: true,
          statusReason: "AVAILABLE",
          totalTableCount: mockTables.length,
          matchingCapacityCount: mockTables.length,
          reservedTableCount: 0,
          availableTableCount: mockTables.length,
          maxTableCapacity: 6,
          sections: ["Ground Floor", "First Floor", "Garden Patio"],
          tables: mockTables,
          allTables: mockTables,
        }),
      });
    });

    const assertListboxInViewport = async (listbox: ReturnType<Page["getByRole"]>) => {
      const vp = page.viewportSize();
      expect(vp).not.toBeNull();
      const box = await listbox.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x, "listbox left edge clipped").toBeGreaterThanOrEqual(-1);
      expect(box!.x + box!.width, "listbox right edge clipped").toBeLessThanOrEqual(vp!.width + 1);
      expect(box!.y, "listbox top edge clipped").toBeGreaterThanOrEqual(-1);
      expect(box!.y + box!.height, "listbox bottom edge clipped").toBeLessThanOrEqual(vp!.height + 1);
    };

    const verifyDropdownKeyboard = async (
      name: string,
      expectedFirstText: string,
      expectedLastText: string
    ) => {
      const trigger = page.getByRole("combobox", { name });
      await expect(trigger).toBeVisible();
      await trigger.scrollIntoViewIfNeeded();
      await trigger.focus();

      // Enter opens and Escape closes returning focus
      await page.keyboard.press("Enter");
      let listbox = page.getByRole("listbox", { name });
      await expect(listbox).toBeVisible();
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      await assertListboxInViewport(listbox);
      await assertNoHorizontalOverflow(page);
      await page.keyboard.press("Escape");
      await expect(listbox).toBeHidden();
      await expect(trigger).toBeFocused();

      // Space opens, ArrowDown / ArrowUp / Home / End navigate, Enter selects
      await page.keyboard.press(" ");
      listbox = page.getByRole("listbox", { name });
      await expect(listbox).toBeVisible();

      const beforeId = await trigger.getAttribute("aria-activedescendant");
      await page.keyboard.press("ArrowDown");
      const afterDownId = await trigger.getAttribute("aria-activedescendant");
      expect(afterDownId).toBeTruthy();
      expect(afterDownId).not.toBe(beforeId);

      await page.keyboard.press("ArrowUp");
      const afterUpId = await trigger.getAttribute("aria-activedescendant");
      expect(afterUpId).toBe(beforeId);

      await page.keyboard.press("Home");
      const homeId = await trigger.getAttribute("aria-activedescendant");
      expect(homeId).toMatch(/-opt-0$/);

      await page.keyboard.press("End");
      const endId = await trigger.getAttribute("aria-activedescendant");
      expect(endId).not.toBe(homeId);

      await page.keyboard.press("Enter");
      await expect(listbox).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(trigger).toContainText(expectedLastText);

      // Reopen and jump back to first option via Home + Enter
      await page.keyboard.press("Enter");
      await expect(page.getByRole("listbox", { name })).toBeVisible();
      await page.keyboard.press("Home");
      await page.keyboard.press("Enter");
      await expect(trigger).toContainText(expectedFirstText);
      await expect(trigger).toBeFocused();
    };

    await page.goto("/reservations", { waitUntil: "domcontentloaded" });
    await assertNoHorizontalOverflow(page);
    await expect(page.getByRole("button", { name: /Window Booth \(G1\)/i })).toBeVisible();

    // Test both dropdowns at project default viewport (1440x900 desktop or 390x844 mobile)
    await verifyDropdownKeyboard("Reservation duration", "60 min", "120 min");
    expect(requestedDurations.some((d) => d === "120")).toBe(true);
    expect(requestedDurations.some((d) => d === "60")).toBe(true);

    await verifyDropdownKeyboard(
      "Filter by floor or section",
      "All Sections",
      "Garden Patio"
    );

    // Confirm section filter applies to both Table Layout and List View
    const sectionTrigger = page.getByRole("combobox", { name: "Filter by floor or section" });
    await sectionTrigger.click();
    await page.getByRole("option", { name: "First Floor" }).click();
    await expect(page.getByRole("button", { name: /Balcony Table \(F1\)/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Window Booth \(G1\)/i })).toBeHidden();

    await page.getByRole("button", { name: /List View/i }).click();
    await expect(page.getByRole("button", { name: /Balcony Table \(F1\)/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Garden Corner \(P1\)/i })).toBeHidden();

    // Narrow phone viewport check (360px)
    await page.setViewportSize({ width: 360, height: 740 });
    await sectionTrigger.scrollIntoViewIfNeeded();
    await sectionTrigger.focus();
    await page.keyboard.press("Enter");
    await assertListboxInViewport(page.getByRole("listbox", { name: "Filter by floor or section" }));
    await assertNoHorizontalOverflow(page);
    await page.keyboard.press("Escape");
    await expect(sectionTrigger).toBeFocused();
  });

  test("Authenticated customer journey: login, PostgreSQL cart persists across reload, checkout & account", async ({
    page,
  }) => {
    test.skip(
      !E2E_CUSTOMER_EMAIL || !E2E_CUSTOMER_PASSWORD,
      "Set E2E_CUSTOMER_EMAIL and E2E_CUSTOMER_PASSWORD to run authenticated live browser flow"
    );

    // 1. Sign in via /login UI (wait for hydration so controlled inputs retain filled values)
    await page.goto("/login", { waitUntil: "load" });
    const emailInput = page.locator('input[type="email"]');
    const passwordInput = page.locator('input[type="password"]');
    await emailInput.fill(E2E_CUSTOMER_EMAIL);
    await passwordInput.fill(E2E_CUSTOMER_PASSWORD);
    await expect(emailInput).toHaveValue(E2E_CUSTOMER_EMAIL);
    await expect(passwordInput).toHaveValue(E2E_CUSTOMER_PASSWORD);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 });

    // 2. Navigate to menu and add a dish to the PostgreSQL-backed cart
    await page.goto("/menu/biryani", { waitUntil: "domcontentloaded" });
    const addBtn = page.getByRole("button", { name: /^add( to cart)?$/i }).first();
    await expect(addBtn).toBeVisible();
    await addBtn.click();

    // Confirm server-backed cart (zero localStorage fallback!)
    await expect(
      page.getByRole("button", { name: /open shopping bag \([1-9]/i })
    ).toBeVisible({ timeout: 10_000 });
    const localStorageCart = await page.evaluate(() =>
      window.localStorage.getItem("mfc_takeaway_cart_v1")
    );
    expect(localStorageCart).toBeNull();

    // 3. Full reload on /cart must preserve cart from PostgreSQL
    await page.goto("/cart", { waitUntil: "domcontentloaded" });
    await assertNoHorizontalOverflow(page);
    await expect(page.getByText(/unique/i).first()).toBeVisible();

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByRole("link", { name: /checkout|proceed/i }).first()).toBeVisible();

    // 4. Open /checkout and verify authenticated customer flow (no sign-in blocker)
    await page.goto("/checkout", { waitUntil: "domcontentloaded" });
    await assertNoHorizontalOverflow(page);
    await expect(page.locator("main")).not.toContainText(/sign in to place/i);

    // 5. Open /account and verify Orders tab renders cleanly
    await page.goto("/account", { waitUntil: "domcontentloaded" });
    await assertNoHorizontalOverflow(page);
    await expect(page.getByRole("button", { name: /orders/i }).first()).toBeVisible();

    // 6. Verify live API health reachable from test context
    const health = await page.request.get(`${API_BASE}/health`);
    expect(health.ok()).toBe(true);
  });
});
