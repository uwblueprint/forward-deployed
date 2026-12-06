import { describe, expect, it } from "vitest";
import { authErrorMessage } from "./authErrorMessage";

function backend(code?: string, status?: number, message = "raw supabase text") {
  return { type: "backend" as const, message, code, status };
}

describe("authErrorMessage", () => {
  it.each([
    ["invalid_credentials", "signIn", { message: "Incorrect email or password." }],
    [
      "email_not_confirmed",
      "signIn",
      {
        message:
          "Confirm your email before logging in. Check your inbox for the link.",
      },
    ],
    [
      "user_already_exists",
      "signUp",
      {
        fieldErrors: {
          email: ["An account with this email already exists. Log in instead."],
        },
      },
    ],
    [
      "email_exists",
      "signUp",
      {
        fieldErrors: {
          email: ["An account with this email already exists. Log in instead."],
        },
      },
    ],
    [
      "weak_password",
      "signUp",
      {
        fieldErrors: {
          password: ["That password is too easy to guess. Choose a stronger one."],
        },
      },
    ],
    [
      "otp_expired",
      "resetVerify",
      { fieldErrors: { code: ["That code is incorrect or has expired."] } },
    ],
    [
      "over_email_send_rate_limit",
      "resend",
      { message: "Too many attempts. Wait a minute, then try again." },
    ],
  ] as const)("maps %s (%s)", (code, context, expected) => {
    expect(authErrorMessage(backend(code), context)).toEqual(expected);
  });

  it("treats a bare 429 as rate limiting", () => {
    expect(authErrorMessage(backend(undefined, 429), "signIn")).toEqual({
      message: "Too many attempts. Wait a minute, then try again.",
    });
  });

  it("treats a coded-less 403 on verify as a bad code", () => {
    expect(authErrorMessage(backend(undefined, 403), "resetVerify")).toEqual({
      fieldErrors: { code: ["That code is incorrect or has expired."] },
    });
  });

  it.each([
    ["signIn", "We couldn't log you in. Try again."],
    ["signUp", "We couldn't create your account. Try again."],
    ["resetRequest", "We couldn't send a reset code. Try again."],
    ["resend", "We couldn't resend the email. Try again."],
  ] as const)("falls back to generic %s copy, never raw text", (context, copy) => {
    const result = authErrorMessage(
      backend("unexpected_failure", 500, 'relation "users" does not exist'),
      context,
    );

    expect(result).toEqual({ message: copy });
    expect(JSON.stringify(result)).not.toContain("relation");
  });
});
