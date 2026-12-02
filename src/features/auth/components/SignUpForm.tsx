"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/common/forms";
import { fieldError } from "../api/fieldError";
import { signUpAction, type SignUpActionState } from "../api/actions";
import { GoogleAuthButton } from "./GoogleAuthButton";
import {
  AuthDivider,
  AuthLinks,
  AuthScreen,
  authLinkClassName,
} from "./AuthShell";

const initialState: SignUpActionState = { status: "idle" };

/**
 * Figma "final design": step 1 is Google + email (561:9235), step 2 is the
 * account details (561:9335). Step 2 also asks for first/last name, which the
 * frame omits but registerSchema requires. On success the action redirects to
 * /check-email.
 */
export function SignUpForm({ next }: { next?: string }) {
  // Email and name fields are controlled so they survive React 19's
  // post-action form reset after a failed submit. Password is deliberately
  // uncontrolled so it's cleared, not repopulated. Don't make it controlled.
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "details">("email");
  const [state, formAction, pending] = useActionState(
    signUpAction,
    initialState,
  );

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
      <AuthScreen title="Create an account">
        <div className="flex flex-col gap-4">
          <GoogleAuthButton next={next} />
          <AuthDivider />
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setStep("details");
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
              onChange={(event) => setEmail(event.target.value)}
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
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Password"
          requiredMark
          error={passwordError}
        />
        <div className="flex flex-col gap-2">
          {state.status === "error" && state.message && (
            <p role="alert" className="text-body-sm text-destructive">
              {state.message}
            </p>
          )}
          <Button
            type="submit"
            disabled={pending}
            className="h-10 w-full gap-2 px-4"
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
