"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/common/forms";
import { fieldError } from "../api/fieldError";
import { signInAction, type SignInActionState } from "../api/actions";
import { INVALID_EMAIL_MESSAGE, looksLikeEmail } from "../utils/looksLikeEmail";
import { EmailStepField } from "./EmailStepField";
import { GoogleAuthButton } from "./GoogleAuthButton";
import {
  AuthDivider,
  AuthLinks,
  AuthScreen,
  authInvalidFieldClassName,
  authLinkClassName,
} from "./AuthShell";

const initialState: SignInActionState = { status: "idle" };

/**
 * Figma "final design": step 1 is Google + email (585:2955), step 2 is
 * email + password (585:3012). Only step 2 submits to the server.
 */
export function SignInForm({ next }: { next?: string }) {
  // Email is controlled so it survives React 19's
  // post-action form reset after a failed submit. Password is deliberately
  // uncontrolled so it's cleared, not repopulated. Don't make it controlled.
  const [email, setEmail] = useState("");
  // The address the last attempt used: the resend link is only for that one.
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [step, setStep] = useState<"email" | "password">("email");
  // Step 1 never reaches the server, so the address is checked here before moving on.
  const [emailStepError, setEmailStepError] = useState<string>();
  const [state, formAction, actionPending] = useActionState(
    signInAction,
    initialState,
  );
  // An invite link comes back to be loaded in full (see redirectAfterAuth);
  // the button stays busy until the browser leaves.
  const redirectTo = state.status === "redirect" ? state.to : undefined;
  const pending = actionPending || Boolean(redirectTo);
  useEffect(() => {
    if (redirectTo) window.location.assign(redirectTo);
  }, [redirectTo]);

  const emailError = fieldError(state.fieldErrors, "email");
  const passwordError = fieldError(state.fieldErrors, "password");

  const links = (
    <AuthLinks>
      <p className="text-muted-foreground">
        Don’t have an account?{" "}
        <Link
          href={
            next ? `/register?next=${encodeURIComponent(next)}` : "/register"
          }
          className={authLinkClassName}
        >
          Register
        </Link>
      </p>
      <Link href="/forgot-password" className={authLinkClassName}>
        Forgot Password
      </Link>
    </AuthLinks>
  );

  if (step === "email") {
    return (
      <AuthScreen title="Welcome Back!">
        <div className="flex flex-col gap-4">
          <GoogleAuthButton next={next} />
          <AuthDivider />
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!looksLikeEmail(email)) {
                setEmailStepError(INVALID_EMAIL_MESSAGE);
                return;
              }
              setStep("password");
            }}
          >
            <EmailStepField
              autoComplete="email"
              placeholder="Enter email address"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setEmailStepError(undefined);
              }}
              error={emailStepError}
            />
            <div className="flex flex-col gap-2">
              <Button type="submit" size="lg" className="w-full">
                Continue
                <ArrowRightIcon />
              </Button>
              {links}
            </div>
          </form>
        </div>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Welcome back!"
      back={{ onClick: () => setStep("email") }}
    >
      <form
        action={formAction}
        onSubmit={() => setSubmittedEmail(email)}
        className="flex flex-col gap-6"
      >
        <input type="hidden" name="next" value={next ?? ""} />
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="Enter email address"
          requiredMark
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={emailError}
          className={authInvalidFieldClassName}
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Password"
          requiredMark
          autoFocus
          error={passwordError}
          className={authInvalidFieldClassName}
        />
        <div className="flex flex-col gap-2">
          {state.status === "error" && state.message && (
            <p role="alert" className="text-body-sm text-danger">
              {state.message}
              {state.unconfirmed && email === submittedEmail && (
                <>
                  {" "}
                  <Link
                    href={
                      next
                        ? `/check-email?next=${encodeURIComponent(next)}`
                        : "/check-email"
                    }
                    className={authLinkClassName}
                  >
                    Resend confirmation email
                  </Link>
                </>
              )}
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="w-full"
          >
            {pending ? "Signing in..." : "Continue"}
            {!pending && <ArrowRightIcon />}
          </Button>
          {links}
        </div>
      </form>
    </AuthScreen>
  );
}
