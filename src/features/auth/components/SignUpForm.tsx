"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/common/forms";
import { fieldError } from "../api/fieldError";
import { signUpAction, type SignUpActionState } from "../api/actions";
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

const initialState: SignUpActionState = { status: "idle" };

/**
 * Figma "final design": step 1 is Google + email (561:9235, drawn without a
 * top bar), step 2 is the account details (561:9335). Step 2 also asks for
 * first/last name, which the frame omits but creating the account needs. On
 * success the action redirects to /check-email.
 */
export function SignUpForm({ next }: { next?: string }) {
  // Email and name fields are controlled so they survive React 19's
  // post-action form reset after a failed submit. Password is deliberately
  // uncontrolled so it's cleared, not repopulated. Don't make it controlled.
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "details">("email");
  // Step 1 never reaches the server, so the address is checked here before moving on.
  const [emailStepError, setEmailStepError] = useState<string>();
  const [state, formAction, actionPending] = useActionState(
    signUpAction,
    initialState,
  );
  // An invite link comes back to be loaded in full (see redirectAfterAuth);
  // the button stays busy until the browser leaves.
  const redirectTo = state.status === "redirect" ? state.to : undefined;
  const pending = actionPending || Boolean(redirectTo);
  useEffect(() => {
    if (redirectTo) window.location.assign(redirectTo);
  }, [redirectTo]);

  const firstNameError = fieldError(state.fieldErrors, "firstName");
  const lastNameError = fieldError(state.fieldErrors, "lastName");
  const emailError = fieldError(state.fieldErrors, "email");
  const passwordError = fieldError(state.fieldErrors, "password");

  const links = (
    <AuthLinks>
      <p className="text-muted-foreground">
        Already have an account?{" "}
        <Link
          href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
          className={authLinkClassName}
        >
          Log in
        </Link>
      </p>
      <Link href="/forgot-password" className={authLinkClassName}>
        Forgot Password
      </Link>
    </AuthLinks>
  );

  if (step === "email") {
    return (
      <AuthScreen title="Create an account" topBar={false}>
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
              setStep("details");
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
      title="Create an account"
      back={{ onClick: () => setStep("email") }}
    >
      <form action={formAction} className="flex flex-col gap-6">
        <input type="hidden" name="next" value={next ?? ""} />
        <div className="grid gap-6 sm:grid-cols-2">
          <FormField
            label="First name"
            name="firstName"
            type="text"
            autoComplete="given-name"
            placeholder="First name"
            requiredMark
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            error={firstNameError}
            className={authInvalidFieldClassName}
          />
          <FormField
            label="Last name"
            name="lastName"
            type="text"
            autoComplete="family-name"
            placeholder="Last name"
            requiredMark
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            error={lastNameError}
            className={authInvalidFieldClassName}
          />
        </div>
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
          autoComplete="new-password"
          placeholder="Password"
          requiredMark
          error={passwordError}
          className={authInvalidFieldClassName}
        />
        <div className="flex flex-col gap-2">
          {state.status === "error" && state.message && (
            <p role="alert" className="text-body-sm text-danger">
              {state.message}
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="w-full"
          >
            {pending ? "Creating account..." : "Continue"}
            {!pending && <ArrowRightIcon />}
          </Button>
          {links}
        </div>
      </form>
    </AuthScreen>
  );
}
