"use client";

import { useState } from "react";
import Link from "next/link";
import { MailIcon } from "lucide-react";
import { FormField } from "@/components/common/forms";
import { resendVerificationEmailAction } from "../api/actions";
import { AuthLinks, AuthScreen, authLinkClassName } from "./AuthShell";
import { ResendButton } from "./ResendButton";

/**
 * Where sign-up lands when Supabase needs the email confirmed. No Figma frame
 * exists for it; it reuses the auth screen layout. `email` comes from the
 * pending-email cookie; without it (e.g. opened directly) the user types it.
 */
export function CheckEmailPanel({
  email: savedEmail,
  next,
}: {
  email: string | null;
  /** Where to go after confirming (e.g. an invite link); kept on resend and the links below. */
  next?: string;
}) {
  const withNext = (path: string) =>
    next ? `${path}?next=${encodeURIComponent(next)}` : path;
  const [typedEmail, setTypedEmail] = useState("");
  // An empty saved address counts as unknown, for both the field and the resend.
  const email = savedEmail?.trim() || null;
  const resendTo = email ?? typedEmail.trim();

  return (
    <AuthScreen
      title="Check your email"
      back={{ href: "/login" }}
      description={
        email ? (
          <p>
            We sent a confirmation link to{" "}
            <span className="font-medium text-foreground">{email}</span>. Open
            it to finish creating your account.
          </p>
        ) : (
          <p>
            We sent you a confirmation link. Open it to finish creating your
            account.
          </p>
        )
      }
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-start gap-3 rounded-lg border border-border bg-background p-4">
          <MailIcon aria-hidden className="mt-1 size-4 shrink-0 text-brand" />
          <div className="flex flex-col gap-2 text-body-sm text-muted-foreground">
            <p>Didn&apos;t get it? Check your spam folder, or resend the email.</p>
            {/* The same screen shows whether or not the address already has an
                account, so nobody can use sign-up to look people up. Say what
                to do in that case instead of implying an email is coming. */}
            <p>
              Already have an account with this address? No new email is sent.{" "}
              <Link href="/login" className={authLinkClassName}>
                Sign in
              </Link>{" "}
              or{" "}
              <Link href="/forgot-password" className={authLinkClassName}>
                reset your password
              </Link>
              .
            </p>
          </div>
        </div>
        {!email && (
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="Enter email address"
            value={typedEmail}
            onChange={(event) => setTypedEmail(event.target.value)}
          />
        )}
        <ResendButton
          key={resendTo}
          action={resendVerificationEmailAction}
          next={next}
          email={resendTo}
          label="Resend confirmation email"
          startWithCooldown={Boolean(email)}
        />
        <AuthLinks>
          <p className="text-muted-foreground">
            Wrong email?{" "}
            <Link href={withNext("/register")} className={authLinkClassName}>
              Sign up again
            </Link>
          </p>
          <Link href={withNext("/login")} className={authLinkClassName}>
            Log in
          </Link>
        </AuthLinks>
      </div>
    </AuthScreen>
  );
}
