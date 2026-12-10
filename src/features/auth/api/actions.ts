"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAllowedOrigin } from "@/lib/allowed-origin";
import { getSafeRedirectPath } from "@/lib/safe-redirect";
import { getSession } from "@/lib/supabase/session";
import {
  requestPasswordReset,
  resendVerificationEmail,
  signInWithEmail,
  signOut,
  signUpWithEmail,
  updatePassword,
  verifyResetCode,
} from "./auth";
import type { AuthError, AuthResult } from "./auth";
import {
  AUTH_MESSAGES,
  authErrorMessage,
  type AuthErrorContext,
} from "./authErrorMessage";
import { checkEmailPath, setPendingEmail } from "./pendingEmail";
import { resolveRoleRedirect } from "./resolveRoleRedirect";

/** Server Action wrapper so Client Components (e.g. the account menu) can sign out. */
export async function signOutAction(): Promise<AuthResult<null>> {
  return signOut();
}

export type ResetFlowActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

export type SignInActionState = {
  status: "idle" | "error" | "redirect";
  message?: string;
  fieldErrors?: Record<string, string[]>;
  /** The account exists but its email isn't confirmed yet; offer a resend. */
  unconfirmed?: boolean;
  /** With status "redirect": where the form loads next, as a full page load. */
  to?: string;
};

export type SignUpActionState = {
  status: "idle" | "error" | "success" | "redirect";
  message?: string;
  fieldErrors?: Record<string, string[]>;
  /** With status "redirect": where the form loads next, as a full page load. */
  to?: string;
};

/**
 * Redirects after signing in or up. An invite link (/auth/invite) is a route
 * handler, and a Server Action's redirect can't land on one: Next shows the
 * page the handler redirects to but leaves the invite URL, token and all, in
 * the address bar. Those go back to the form, which loads them in full.
 */
function redirectAfterAuth(path: string): { status: "redirect"; to: string } {
  if (new URL(path, "http://n").pathname.startsWith("/auth/")) {
    return { status: "redirect", to: path };
  }
  redirect(path);
}

/** Field errors pass through; Supabase failures become friendly copy. */
function toErrorState(
  error: AuthError,
  context: AuthErrorContext,
): {
  status: "error";
  message?: string;
  fieldErrors?: Record<string, string[]>;
} {
  if (error.type === "validation") {
    return { status: "error", fieldErrors: error.fieldErrors };
  }

  return { status: "error", ...authErrorMessage(error, context) };
}

function isLocalhost(host: string): boolean {
  const hostname = host.split(":")[0];
  return hostname === "localhost" || hostname === "127.0.0.1";
}

/**
 * Browsers send `Origin` on same-origin POSTs (including Server Action
 * submissions), so prefer it. Fall back to `host` + `x-forwarded-proto`
 * only when it's missing, guessing "http" for localhost since
 * `x-forwarded-proto` is typically only set behind a proxy. `Origin`/`Host`
 * are attacker-controlled, so the result is checked against
 * `isAllowedOrigin` before being returned — this is a second line of
 * defense alongside Supabase's own Redirect URLs allowlist. Returns
 * undefined if there's no host to build from, or if the resolved origin
 * isn't allowlisted, rather than constructing a malformed or untrusted URL.
 */
function resolveOrigin(
  headersList: Awaited<ReturnType<typeof headers>>,
): string | undefined {
  const origin = headersList.get("origin");
  if (origin) {
    return isAllowedOrigin(origin) ? origin : undefined;
  }

  const host = headersList.get("host");
  if (!host) {
    return undefined;
  }

  const protocol =
    headersList.get("x-forwarded-proto") ??
    (isLocalhost(host) ? "http" : "https");

  const fallbackOrigin = `${protocol}://${host}`;
  return isAllowedOrigin(fallbackOrigin) ? fallbackOrigin : undefined;
}

export async function requestPasswordResetAction(
  _prevState: ResetFlowActionState,
  formData: FormData,
): Promise<ResetFlowActionState> {
  const result = await requestPasswordReset({
    email: String(formData.get("email") ?? ""),
  });

  if (!result.ok) {
    return toErrorState(result.error, "resetRequest");
  }

  return {
    status: "success",
    message: "If an account exists for that email, we've sent a code.",
  };
}

export async function resendVerificationEmailAction(
  _prevState: ResetFlowActionState,
  formData: FormData,
): Promise<ResetFlowActionState> {
  const headersList = await headers();
  const origin = resolveOrigin(headersList);
  const safeNext = getSafeRedirectPath(
    String(formData.get("next") ?? ""),
    "/dashboard",
  );

  const result = await resendVerificationEmail(
    { email: String(formData.get("email") ?? "") },
    origin
      ? {
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
        }
      : undefined,
  );

  if (!result.ok) {
    return toErrorState(result.error, "resend");
  }

  return {
    status: "success",
    message:
      "If an account exists and needs verification, we've sent a new confirmation email.",
  };
}

export async function verifyResetCodeAction(
  _prevState: ResetFlowActionState,
  formData: FormData,
): Promise<ResetFlowActionState> {
  const result = await verifyResetCode({
    email: String(formData.get("email") ?? ""),
    code: String(formData.get("code") ?? ""),
  });

  if (!result.ok) {
    return toErrorState(result.error, "resetVerify");
  }

  return { status: "success" };
}

export async function updatePasswordAction(
  _prevState: ResetFlowActionState,
  formData: FormData,
): Promise<ResetFlowActionState> {
  const { user } = await getSession();

  if (!user) {
    return {
      status: "error",
      message: "Your reset session has expired. Start over.",
    };
  }

  const result = await updatePassword({
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });

  if (!result.ok) {
    return toErrorState(result.error, "resetUpdate");
  }

  // Staff and volunteers land on different pages; don't send an admin to the volunteer one.
  redirect(await resolveRoleRedirect(user));
}

export async function signInAction(
  _prevState: SignInActionState,
  formData: FormData,
): Promise<SignInActionState> {
  const email = String(formData.get("email") ?? "");
  const result = await signInWithEmail({
    email,
    password: String(formData.get("password") ?? ""),
  });

  if (!result.ok) {
    if (
      result.error.type === "backend" &&
      result.error.code === "email_not_confirmed"
    ) {
      await setPendingEmail(email);
      return {
        status: "error",
        message: AUTH_MESSAGES.emailNotConfirmed,
        unconfirmed: true,
      };
    }

    return toErrorState(result.error, "signIn");
  }

  const user = result.data.user;
  const fallback = user ? await resolveRoleRedirect(user) : "/dashboard";
  const redirectPath = getSafeRedirectPath(
    String(formData.get("next") ?? ""),
    fallback,
  );

  return redirectAfterAuth(redirectPath);
}

export async function signUpAction(
  _prevState: SignUpActionState,
  formData: FormData,
): Promise<SignUpActionState> {
  const headersList = await headers();
  const origin = resolveOrigin(headersList);
  const rawNext = String(formData.get("next") ?? "");
  const safeNext = getSafeRedirectPath(rawNext, "/dashboard");
  // Only carried to /check-email when the user was headed somewhere specific.
  const pendingPath = checkEmailPath(rawNext ? safeNext : undefined);

  const email = String(formData.get("email") ?? "");

  const result = await signUpWithEmail(
    {
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? ""),
      email,
      password: String(formData.get("password") ?? ""),
    },
    origin
      ? {
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
        }
      : undefined,
  );

  if (!result.ok) {
    // Some Supabase settings report a taken address as an error instead of an
    // obfuscated user. Send it to /check-email too, so the form never reveals
    // whether an account exists (decided for FOR-104).
    const { error } = result;
    if (
      error.type === "backend" &&
      (error.code === "user_already_exists" || error.code === "email_exists")
    ) {
      await setPendingEmail(email);
      redirect(pendingPath);
    }
    return toErrorState(error, "signUp");
  }

  if (result.data.session) {
    return redirectAfterAuth(safeNext);
  }

  // A taken address lands here too: Supabase returns an obfuscated user and
  // sends nothing. Treating it like a new sign-up means the form never reveals
  // whether an account exists (decided for FOR-104).
  await setPendingEmail(email);
  redirect(pendingPath);
}
