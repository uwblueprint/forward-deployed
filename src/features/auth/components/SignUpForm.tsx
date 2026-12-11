"use client";

import { useState } from "react";
import { FormField } from "@/components/common/forms";
import { fieldError } from "../api/fieldError";
import { signUpAction, type SignUpActionState } from "../api/actions";
import { useAuthFormAction } from "../hooks/useAuthFormAction";
import { withNext } from "../utils/withNext";
import {
  AuthFormLinks,
  AuthScreen,
  ContinueButton,
  authInvalidFieldClassName,
} from "./AuthShell";
import { EmailFirstStep } from "./EmailFirstStep";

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
  const [state, formAction, pending] = useAuthFormAction(
    signUpAction,
    initialState,
  );

  const links = (
    <AuthFormLinks
      prompt="Already have an account?"
      label="Log in"
      href={withNext("/login", next)}
    />
  );

  if (step === "email") {
    return (
      <EmailFirstStep
        title="Create an account"
        topBar={false}
        next={next}
        email={email}
        onEmailChange={setEmail}
        onContinue={() => setStep("details")}
        links={links}
      />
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
            error={fieldError(state.fieldErrors, "firstName")}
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
            error={fieldError(state.fieldErrors, "lastName")}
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
          error={fieldError(state.fieldErrors, "email")}
          className={authInvalidFieldClassName}
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Password"
          requiredMark
          error={fieldError(state.fieldErrors, "password")}
          className={authInvalidFieldClassName}
        />
        <div className="flex flex-col gap-2">
          {state.status === "error" && state.message && (
            <p role="alert" className="text-body-sm text-danger">
              {state.message}
            </p>
          )}
          <ContinueButton pending={pending} pendingLabel="Creating account..." />
          {links}
        </div>
      </form>
    </AuthScreen>
  );
}
