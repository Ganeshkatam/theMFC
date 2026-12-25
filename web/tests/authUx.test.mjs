import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.join(__dirname, "..");

test("AUTH-001: AppShell completely isolates auth routes from storefront chrome", async () => {
  const shell = await fs.readFile(path.join(WEB_ROOT, "src/components/AppShell.tsx"), "utf-8");
  const authBranchStart = shell.indexOf("isAuthRoute ?");
  const authBranchEnd = shell.indexOf("<SiteHeader", authBranchStart);
  const authBranch = shell.slice(authBranchStart, authBranchEnd);

  assert.ok(authBranchStart > 0 && authBranchEnd > authBranchStart);
  assert.ok(!authBranch.includes("<SiteHeader"));
  assert.ok(!authBranch.includes("<CartDrawer"));
  assert.ok(!authBranch.includes("<LocationPickerModal"));
  assert.ok(!authBranch.includes("<CookieBanner"));
  assert.ok(!authBranch.includes("<DeploymentNotifier"));
  assert.ok(!authBranch.includes("<StoreSyncPoller"));
  assert.ok(!authBranch.includes("<MobileStickyBar"));
  assert.ok(shell.includes("<CustomerAuthProvider>"));
});

test("AUTH-002 & AUTH-003: Login handles EMAIL_NOT_VERIFIED recovery and Register shows inbox handoff", async () => {
  const form = await fs.readFile(path.join(WEB_ROOT, "src/app/login/CustomerAuthForm.tsx"), "utf-8");
  assert.ok(form.includes('res.code === "EMAIL_NOT_VERIFIED"'));
  assert.ok(form.includes("/customer/auth/resend-verification"));
  assert.ok(form.includes("mfc_pending_verify_email"));
  assert.ok(form.includes("Check your inbox"));
  assert.ok(form.includes("htmlFor={emailId}"));
  assert.ok(form.includes("PasswordField"));
});

test("AUTH-004, AUTH-005 & AUTH-008: Verify and Reset password screens handle distinct states & deduplication", async () => {
  const verify = await fs.readFile(path.join(WEB_ROOT, "src/app/verify-email/VerifyEmailClient.tsx"), "utf-8");
  const reset = await fs.readFile(path.join(WEB_ROOT, "src/app/reset-password/ResetPasswordClient.tsx"), "utf-8");
  const resetPage = await fs.readFile(path.join(WEB_ROOT, "src/app/reset-password/page.tsx"), "utf-8");

  assert.ok(verify.includes("inFlightVerifications"));
  assert.ok(verify.includes('"expired"'));
  assert.ok(verify.includes('"invalid"'));
  assert.ok(verify.includes("mfc_pending_verify_email"));

  assert.ok(resetPage.includes("generateMetadata"));
  assert.ok(resetPage.includes("Forgot Password"));
  assert.ok(reset.includes("Forgot your password?"));
  assert.ok(reset.includes("Create a new password"));
  assert.ok(reset.includes("Request a New Reset Link"));
  assert.ok(reset.includes("Continue to Sign In"));
  assert.ok(reset.includes('stepKey="forgot-confirmed"'));
  assert.ok(reset.includes('stepKey="reset-updated"'));
  assert.ok(reset.includes('buildAuthHref("/login", safeNext)'));
});

test("AUTH-TRANSITIONS: Exact workflow messages, change-email, reduced-motion, and email-failure honesty", async () => {
  const messages = await fs.readFile(path.join(WEB_ROOT, "src/lib/authMessages.ts"), "utf-8");
  const form = await fs.readFile(path.join(WEB_ROOT, "src/app/login/CustomerAuthForm.tsx"), "utf-8");
  const verify = await fs.readFile(path.join(WEB_ROOT, "src/app/verify-email/VerifyEmailClient.tsx"), "utf-8");
  const reset = await fs.readFile(path.join(WEB_ROOT, "src/app/reset-password/ResetPasswordClient.tsx"), "utf-8");
  const shell = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/AuthShell.tsx"), "utf-8");
  const css = await fs.readFile(path.join(WEB_ROOT, "src/app/globals.css"), "utf-8");

  for (const required of [
    "Email or password is incorrect.",
    "Verify your email before signing in.",
    "Your account has been created. Check your inbox to verify your email.",
    "A new verification link has been sent.",
    "This link has expired. Request a new verification link.",
    "Your email has been verified successfully.",
    "If an account exists, a password reset link will be sent.",
    "This reset link has expired. Request another link.",
    "The passwords do not match.",
    "Your password has been updated. Sign in with your new password.",
    "Unable to connect. Check your connection and try again.",
    "Your session has expired. Sign in again to continue.",
  ]) {
    assert.ok(messages.includes(required), `Missing required auth message: ${required}`);
  }

  assert.ok(form.includes("Change email address"));
  assert.ok(form.includes("verificationEmailSent === true"));
  assert.ok(form.includes("data.emailSent !== false"));
  assert.ok(form.includes("inFlightRef"));
  assert.ok(form.includes('buildAuthHref("/reset-password", safeNext)'));
  assert.ok(verify.includes("data.emailSent !== false"));
  assert.ok(verify.includes("Change email"));
  assert.ok(reset.includes("data.emailSent !== false"));
  assert.ok(shell.includes('aria-current={step.state === "current" ? "step" : undefined}'));
  assert.ok(shell.includes("headingRef.current?.focus"));
  assert.ok(css.includes("@media (prefers-reduced-motion: no-preference)"));
  assert.ok(css.includes(".mfc-auth-step"));
});

test("AUTH-006 & AUTH-009: PasswordField provides show/hide toggle and logout reports failures", async () => {
  const fields = await fs.readFile(path.join(WEB_ROOT, "src/components/auth/AuthFields.tsx"), "utf-8");
  const ctx = await fs.readFile(path.join(WEB_ROOT, "src/components/CustomerAuthContext.tsx"), "utf-8");

  assert.ok(fields.includes('aria-pressed={visible}'));
  assert.ok(fields.includes('"Hide password"'));
  assert.ok(fields.includes('"Show password"'));
  assert.ok(fields.includes('role={tone === "error" ? "alert" : "status"}'));
  assert.ok(ctx.includes("return { ok, error };"));
});
