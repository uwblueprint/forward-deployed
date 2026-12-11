import type { AuthError } from "./auth";

/** Which form the error came from; picks the fallback copy and field mapping. */
export type AuthErrorContext =
  | "signIn"
  | "signUp"
  | "resetRequest"
  | "resetVerify"
  | "resetUpdate"
  | "resend";

export type FriendlyAuthError = {
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

export const AUTH_MESSAGES = {
  invalidCredentials: "Incorrect email or password.",
  emailNotConfirmed:
    "Confirm your email before logging in. Check your inbox for the link.",
  emailTaken: "An account with this email already exists. Log in instead.",
  rateLimited: "Too many attempts. Wait a minute, then try again.",
  weakPassword: "That password is too easy to guess. Choose a stronger one.",
  samePassword: "Choose a password different from your current one.",
  invalidCode: "That code is incorrect or has expired.",
  sessionExpired: "Your reset session has expired. Start over.",
  signupDisabled: "Sign-ups are turned off right now.",
} as const;

const FALLBACK: Record<AuthErrorContext, string> = {
  signIn: "We couldn't log you in. Try again.",
  signUp: "We couldn't create your account. Try again.",
  resetRequest: "We couldn't send a reset code. Try again.",
  resetVerify: "We couldn't verify that code. Try again.",
  resetUpdate: "We couldn't update your password. Try again.",
  resend: "We couldn't resend the email. Try again.",
};

const RATE_LIMIT_CODES = new Set([
  "over_email_send_rate_limit",
  "over_request_rate_limit",
  "over_sms_send_rate_limit",
]);

/** Supabase refused because of too many requests: by code, or a bare 429. */
export function isRateLimitError(error: { code?: string; status?: number }): boolean {
  return (error.code !== undefined && RATE_LIMIT_CODES.has(error.code)) || error.status === 429;
}

/**
 * Maps a Supabase auth failure to copy that's safe to show. Never returns the
 * raw Supabase message: it can leak internals or read as jargon. Unknown
 * codes fall back to a generic per-form message.
 *
 * Supabase codes: https://supabase.com/docs/guides/auth/debugging/error-codes
 */
export function authErrorMessage(
  error: Extract<AuthError, { type: "backend" }>,
  context: AuthErrorContext,
): FriendlyAuthError {
  const { code, status } = error;

  if (isRateLimitError(error)) {
    return { message: AUTH_MESSAGES.rateLimited };
  }

  switch (code) {
    case "invalid_credentials":
      return { message: AUTH_MESSAGES.invalidCredentials };
    case "email_not_confirmed":
      return { message: AUTH_MESSAGES.emailNotConfirmed };
    case "user_already_exists":
    case "email_exists":
      return { fieldErrors: { email: [AUTH_MESSAGES.emailTaken] } };
    case "weak_password":
      return { fieldErrors: { password: [AUTH_MESSAGES.weakPassword] } };
    case "same_password":
      return { fieldErrors: { password: [AUTH_MESSAGES.samePassword] } };
    case "otp_expired":
      return { fieldErrors: { code: [AUTH_MESSAGES.invalidCode] } };
    case "session_not_found":
    case "session_expired":
      return { message: AUTH_MESSAGES.sessionExpired };
    case "signup_disabled":
    case "email_provider_disabled":
      return { message: AUTH_MESSAGES.signupDisabled };
  }

  // verifyOtp can fail with a bare 403 and no code for a wrong code.
  if (context === "resetVerify" && (status === 400 || status === 403)) {
    return { fieldErrors: { code: [AUTH_MESSAGES.invalidCode] } };
  }

  return { message: FALLBACK[context] };
}
