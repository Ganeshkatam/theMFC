/**
 * Canonical customer-facing authentication feedback messages.
 * Every route reads from this single source of truth so messages stay
 * accurate to real backend outcomes and never leak internal errors.
 */
export const AUTH_MESSAGES = {
  invalidCredentials: "Email or password is incorrect.",
  unverifiedEmail: "Verify your email before signing in.",
  registrationSuccess: "Check your inbox to verify your email.",
  registrationEmailNotSent:
    "Your account has been created, though we couldn't send the verification email right now. Use resend below to retry.",
  duplicateAccount:
    "We couldn't create an account with this email. If you already registered, try signing in or resetting your password.",
  verificationEmailSent: "A new verification link has been sent.",
  verificationEmailFailed:
    "We couldn't send the verification email right now. Please try again in a moment.",
  verificationSuccess: "Email verified. Continue to sign in.",
  verificationExpired: "This verification link has expired. Request another.",
  verificationInvalid:
    "This verification link is no longer valid. Request another.",
  verificationUnavailable:
    "The verification service is temporarily unavailable. Please retry in a moment.",
  resetEmailRequested:
    "If an account exists for this email address, a password reset link will be sent.",
  resetEmailFailed:
    "We couldn't send the password reset email right now. Please try again in a moment.",
  resetLinkExpired: "This reset link has expired. Request a new one.",
  passwordMismatch: "Passwords do not match.",
  passwordLength: "Choose a password between 8 and 128 characters.",
  passwordUpdated:
    "Your password has been updated. Sign in with your new password.",
  networkFailure:
    "Unable to complete the request. Check your connection and retry.",
  sessionExpired: "Your session has expired. Sign in again.",
} as const;

export const PENDING_VERIFY_EMAIL_KEY = "mfc_pending_verify_email";

export function savePendingVerifyEmail(email: string) {
  try {
    const clean = email.trim().toLowerCase();
    if (clean) {
      window.sessionStorage.setItem(PENDING_VERIFY_EMAIL_KEY, clean);
    }
  } catch {
    // Ignore restricted browser storage
  }
}

export function readPendingVerifyEmail(): string {
  try {
    return window.sessionStorage.getItem(PENDING_VERIFY_EMAIL_KEY) || "";
  } catch {
    return "";
  }
}

export function clearPendingVerifyEmail() {
  try {
    window.sessionStorage.removeItem(PENDING_VERIFY_EMAIL_KEY);
  } catch {
    // Ignore restricted browser storage
  }
}

export function describeReturnDestination(nextPath: string): string | null {
  if (!nextPath) return null;
  if (nextPath.startsWith("/checkout"))
    return "You'll go straight back to checkout after signing in.";
  if (nextPath.startsWith("/orders"))
    return "You'll return to your orders right after signing in.";
  if (nextPath.startsWith("/reservations"))
    return "You'll return to table reservations right after signing in.";
  if (nextPath.startsWith("/qr"))
    return "You'll return to your table menu right after signing in.";
  if (nextPath.startsWith("/cart"))
    return "You'll return to your bag right after signing in.";
  if (nextPath.startsWith("/account"))
    return "You'll open your account right after signing in.";
  return "You'll return to where you left off right after signing in.";
}
