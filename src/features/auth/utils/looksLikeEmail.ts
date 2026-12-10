// Loose on purpose: something@something.tld. The server decides what is a real account.
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The email-first steps never reach the server, so they check the address here before moving on. */
export function looksLikeEmail(value: string): boolean {
  return LOOKS_LIKE_EMAIL.test(value.trim());
}

export const INVALID_EMAIL_MESSAGE = "Enter a valid email address.";
