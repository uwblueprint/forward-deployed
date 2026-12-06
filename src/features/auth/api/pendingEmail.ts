import { cookies } from "next/headers";
import { resendVerificationSchema } from "../schemas/authSchema";

const PENDING_EMAIL_COOKIE = "fd_pending_email";

/** Route that reads the cookie; scoping the cookie to it keeps it off every other request. */
export const CHECK_EMAIL_PATH = "/check-email";

/**
 * /check-email, keeping where the user was headed (e.g. an invite link) so a
 * resent confirmation email still leads there. `next` is a path, not personal
 * data, so unlike the email it can go in the URL.
 */
export function checkEmailPath(next?: string): string {
  return next
    ? `${CHECK_EMAIL_PATH}?next=${encodeURIComponent(next)}`
    : CHECK_EMAIL_PATH;
}

/**
 * Remembers which address is waiting on a confirmation email so
 * /check-email can show it and resend to it. A short-lived httpOnly cookie,
 * not a query param, so the address stays out of URLs, history and logs.
 *
 * Call from a Server Action or Route Handler only (cookies can't be set while
 * rendering).
 */
export async function setPendingEmail(email: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(PENDING_EMAIL_COOKIE, email, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: CHECK_EMAIL_PATH,
    maxAge: 60 * 60,
  });
}

/** The pending address, or null if missing, expired or not a valid email. */
export async function getPendingEmail(): Promise<string | null> {
  const cookieStore = await cookies();
  const parsed = resendVerificationSchema.safeParse({
    email: cookieStore.get(PENDING_EMAIL_COOKIE)?.value,
  });

  return parsed.success ? parsed.data.email : null;
}
