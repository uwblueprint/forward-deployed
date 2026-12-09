"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/common/forms";
import { fieldError } from "../api/fieldError";
import { signInAction, type SignInActionState } from "../api/actions";
import { GoogleAuthButton } from "./GoogleAuthButton";
import {
  AuthDivider,
  AuthLinks,
  AuthScreen,
  authLinkClassName,
} from "./AuthShell";

const initialState: SignInActionState = { status: "idle" };

// Loose on purpose: something@something.tld. The server decides what is a real account.
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const [state, formAction, pending] = useActionState(
    signInAction,
    initialState,
  );

  const emailError = fieldError(state.fieldErrors, "email");
  const passwordError = fieldError(state.fieldErrors, "password");

  const links = (
    <AuthLinks>
      <p className="text-muted-foreground">
        Don&apos;t have an account?{" "}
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
              if (!LOOKS_LIKE_EMAIL.test(email.trim())) {
                setEmailStepError("Enter a valid email address.");
                return;
              }
              setStep("password");
            }}
          >
            <FormField
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="Enter email address"
              hideLabel
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setEmailStepError(undefined);
              }}
              error={emailStepError}
            />
            <div className="flex flex-col gap-2">
              <Button type="submit" className="h-10 w-full gap-2 px-4">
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
        />
        <div className="flex flex-col gap-2">
          {state.status === "error" && state.message && (
            <p role="alert" className="text-body-sm text-destructive">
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
            disabled={pending}
            className="h-10 w-full gap-2 px-4"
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
