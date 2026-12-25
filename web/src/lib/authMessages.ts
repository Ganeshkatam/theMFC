/**
 * Canonical customer-facing authentication feedback messages.
 * Keep every auth screen aligned to these exact outcomes and never claim an
 * email was sent when the backend reports failure or skipped delivery.
 */
export const AUTH_MESSAGES = {
  invalidCredentials: "Email or password is incorrect.",
  unverifiedEmail: "Verify your email before signing in.",
  registrationSuccess:
    "Your account has been created. Check your inbox to verify your email.",
  registrationEmailNotSent:
    "Your account has been created, though we couldn't send the verification email right now. Use resend below to try again.",
  verificationEmailSent: "A new verification link has been sent.",
  verificationEmailFailed:
    "We couldn't send the verification email right now. Please try again in a moment.",
  verificationExpired:
    "This link has expired. Request a new verification link.",
  verificationInvalid:
    "This verification link is no longer valid. Request a new verification link.",
  verificationSuccess: "Your email has been verified successfully.",
  resetEmailRequested:
    "If an account exists, a password reset link will be sent.",
  resetEmailFailed:
    "We couldn't send the password reset email right now. Please try again in a moment.",
  resetLinkExpired: "This reset link has expired. Request another link.",
  passwordMismatch: "The passwords do not match.",
  passwordLength: "Choose a password between 8 and 128 characters.",
  passwordUpdated:
    "Your password has been updated. Sign in with your new password.",
  networkFailure: "Unable to connect. Check your connection and try again.",
  sessionExpired: "Your session has expired. Sign in again to continue.",
} as const;
