import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.join(__dirname, "..");

test("AUTH-SHELL: AppShell isolates auth routes from storefront chrome AND storefront providers", async () => {
  const shell = await fs.readFile(path.join(WEB_ROOT, "src/components/AppShell.tsx"), "utf-8");
  const start = shell.indexOf("if (isAuthRoute)");
  const end = shell.indexOf("return (\n    <QueryProvider>", start);
  const block = shell.slice(start, end > start ? end : start + 500);

  assert.ok(start > 0);
  assert.ok(block.includes("<CustomerAuthProvider>"));
  assert.ok(block.includes("<MotionConfig reducedMotion=\"user\">"));
  assert.ok(!block.includes("<CartProvider>"));
  assert.ok(!block.includes("<LocationProvider>"));
  assert.ok(!block.includes("<QueryProvider>"));
  assert.ok(!block.includes("<SiteHeader"));
  assert.ok(!block.includes("<CartDrawer"));
  assert.ok(!block.includes("<CookieBanner"));
  assert.ok(!block.includes("<DeploymentNotifier"));
  assert.ok(!block.includes("<StoreSyncPoller"));
  assert.ok(!block.includes("<MobileStickyBar"));
  assert.ok(!block.includes("{footer}"));

  const layout = await fs.readFile(path.join(WEB_ROOT, "src/app/layout.tsx"), "utf-8");
  assert.ok(layout.includes("x-mfc-pathname"));
  assert.ok(layout.includes("isAdminSurface || isAuthRoute ? null"));
});

test("AUTH-DISTINCT: All five auth experiences have genuinely distinct compositions and separate components", async () => {
  const login = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/LoginView.tsx"), "utf-8");
  const register = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/RegisterView.tsx"), "utf-8");
  const verify = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/VerifyEmailView.tsx"), "utf-8");
  const forgot = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/ForgotPasswordView.tsx"), "utf-8");
  const reset = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/NewPasswordView.tsx"), "utf-8");

  const tags = [
    login.match(/data-auth-composition="([^"]+)"/)?.[1],
    register.match(/data-auth-composition="([^"]+)"/)?.[1],
    verify.match(/data-auth-composition="([^"]+)"/)?.[1],
    forgot.match(/data-auth-composition="([^"]+)"/)?.[1],
    reset.match(/data-auth-composition="([^"]+)"/)?.[1],
  ];
  assert.equal(tags.filter(Boolean).length, 5);
  assert.equal(new Set(tags).size, 5, `Expected 5 unique compositions, got: ${tags.join(", ")}`);

  // Confirm superseded monolithic/shared template files stay removed
  for (const removed of [
    "src/components/auth/AuthShell.tsx",
    "src/components/auth/AuthFields.tsx",
    "src/app/login/CustomerAuthForm.tsx",
    "src/app/verify-email/VerifyEmailClient.tsx",
    "src/app/reset-password/ResetPasswordClient.tsx",
  ]) {
    await assert.rejects(fs.access(path.join(WEB_ROOT, removed)), `${removed} should be deleted`);
  }
});

test("AUTH-PRIMITIVES: All eight reusable primitives exist with accessible controls", async () => {
  const primitives = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/primitives.tsx"), "utf-8");
  for (const name of [
    "export function AuthTextField",
    "export function PasswordField",
    "export function AuthButton",
    "export function InlineFieldError",
    "export function AuthStatusMessage",
    "export function PasswordRequirements",
    "export function AuthLoadingIndicator",
    "export function AuthTransitionContainer",
  ]) {
    assert.ok(primitives.includes(name), `Missing primitive: ${name}`);
  }
  assert.ok(primitives.includes("aria-pressed={visible}"));
  assert.ok(primitives.includes('role={tone === "error" ? "alert" : "status"}'));
});

test("AUTH-MESSAGES: Exact feedback messages, honest email delivery, and recovery states", async () => {
  const messages = await fs.readFile(path.join(WEB_ROOT, "src/lib/authMessages.ts"), "utf-8");
  const verify = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/VerifyEmailView.tsx"), "utf-8");
  const forgot = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/ForgotPasswordView.tsx"), "utf-8");
  const reset = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/NewPasswordView.tsx"), "utf-8");
  const register = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/RegisterView.tsx"), "utf-8");
  const ctx = await fs.readFile(path.join(WEB_ROOT, "src/components/CustomerAuthContext.tsx"), "utf-8");

  for (const required of [
    "Email or password is incorrect.",
    "Verify your email before signing in.",
    "Check your inbox to verify your email.",
    "Email verified. Continue to sign in.",
    "This verification link has expired. Request another.",
    "If an account exists for this email address, a password reset link will be sent.",
    "This reset link has expired. Request a new one.",
    "Passwords do not match.",
    "Your password has been updated. Sign in with your new password.",
    "Unable to complete the request. Check your connection and retry.",
    "Your session has expired. Sign in again.",
  ]) {
    assert.ok(messages.includes(required), `Missing required message: ${required}`);
  }

  assert.ok(verify.includes("inFlightVerifications"));
  assert.ok(verify.includes('"unavailable"'));
  assert.ok(verify.includes('"expired"'));
  assert.ok(verify.includes('"invalid"'));
  assert.ok(verify.includes('"missing"'));
  assert.ok(verify.includes("useCooldown"));
  assert.ok(register.includes("confirmPassword"));
  assert.ok(register.includes("Change email address"));
  assert.ok(register.includes("verificationEmailSent === true"));
  assert.ok(forgot.includes("No password has been changed yet."));
  assert.ok(reset.includes("data.emailSent") || !reset.includes("forgot-password"));
  assert.ok(reset.includes("signed out from other devices"));
  assert.ok(ctx.includes("return { ok, error };"));
});
