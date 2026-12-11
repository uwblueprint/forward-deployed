import type { Session, User } from "@supabase/supabase-js";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Result } from "@/lib/result";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyResetCodeSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterInput,
  type ResendVerificationInput,
  type ResetPasswordInput,
  type VerifyResetCodeInput,
} from "../schemas/authSchema";

/*
 * Plain server-side functions — not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 */

export type AuthError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | {
      type: "backend";
      /** Raw Supabase text. Log it if needed; never show it to users. */
      message: string;
      code?: string;
      status?: number;
    };

export type AuthResult<T> = Result<T, AuthError>;

export type AuthSessionData = {
  user: User | null;
  session: Session | null;
};

type Failure = { ok: false; error: AuthError };

function invalid(error: z.ZodError): Failure {
  return {
    ok: false,
    error: { type: "validation", fieldErrors: z.flattenError(error).fieldErrors },
  };
}

/**
 * Keeps Supabase's `code`/`status` so callers can map the failure to
 * friendly copy (see `authErrorMessage`) instead of showing raw text.
 */
function failed(error: {
  message: string;
  code?: string;
  status?: number;
}): Failure {
  return {
    ok: false,
    error: {
      type: "backend",
      message: error.message,
      ...(error.code !== undefined ? { code: error.code } : {}),
      ...(error.status !== undefined ? { status: error.status } : {}),
    },
  };
}

export async function signInWithEmail(
  input: LoginInput,
): Promise<AuthResult<AuthSessionData>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) return failed(error);

  return { ok: true, data: { user: data.user, session: data.session } };
}

export async function signUpWithEmail(
  input: RegisterInput,
  options?: { emailRedirectTo?: string },
): Promise<AuthResult<AuthSessionData>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      ...(options?.emailRedirectTo
        ? { emailRedirectTo: options.emailRedirectTo }
        : {}),
      data: {
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
      },
    },
  });
  if (error) return failed(error);

  return { ok: true, data: { user: data.user, session: data.session } };
}

const RATE_LIMIT_CODES = new Set(["over_email_send_rate_limit", "over_request_rate_limit"]);

function isRateLimitError(error: { code?: string; status?: number }): boolean {
  return (
    (error.code !== undefined && RATE_LIMIT_CODES.has(error.code)) ||
    error.status === 429
  );
}

/**
 * Unlike `requestPasswordReset`'s `resetPasswordForEmail`, Supabase's
 * `resend` can return account-revealing errors (e.g. `user_not_found`, or an
 * already-confirmed account). Only rate-limit errors are surfaced; every
 * other error is logged (code/status only, never the email) and swallowed
 * so the response is identical whether or not the account exists.
 */
export async function resendVerificationEmail(
  input: ResendVerificationInput,
  options?: { emailRedirectTo?: string },
): Promise<AuthResult<null>> {
  const parsed = resendVerificationSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    ...(options?.emailRedirectTo
      ? { options: { emailRedirectTo: options.emailRedirectTo } }
      : {}),
  });

  if (error) {
    if (isRateLimitError(error)) return failed(error);
    console.error("resendVerificationEmail suppressed error", {
      code: error.code,
      status: error.status,
    });
  }

  return { ok: true, data: null };
}

export async function signOut(): Promise<AuthResult<null>> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signOut();
  if (error) return failed(error);

  return { ok: true, data: null };
}

/**
 * Supabase's `resetPasswordForEmail` doesn't reveal whether an account
 * exists for the email either way, so any error it does return is a real
 * failure (e.g. rate limiting), not an account-existence signal — safe to
 * surface without enabling account discovery.
 */
export async function requestPasswordReset(
  input: ForgotPasswordInput,
): Promise<AuthResult<null>> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createServerSupabaseClient();
  // No redirectTo: this is the code-based flow (the email contains {{ .Token }}
  // and the user types it in), so there's no link to redirect from. If a
  // link-based reset is added later, pass redirectTo pointing at /auth/confirm
  // and allow the "recovery" type there.
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
  );
  if (error) return failed(error);

  return { ok: true, data: null };
}

/**
 * `verifyOtp` with `type: "recovery"` both checks the code and signs the
 * user in, establishing the session `updatePassword` relies on.
 */
export async function verifyResetCode(
  input: VerifyResetCodeInput,
): Promise<AuthResult<AuthSessionData>> {
  const parsed = verifyResetCodeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.code,
    type: "recovery",
  });
  if (error) return failed(error);

  return { ok: true, data: { user: data.user, session: data.session } };
}

/** Requires an existing session, established by `verifyResetCode`. */
export async function updatePassword(
  input: ResetPasswordInput,
): Promise<AuthResult<null>> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error) return failed(error);

  return { ok: true, data: null };
}
