"use client";

import { useState } from "react";
import Link from "next/link";
import { FormField } from "@/components/common/forms";
import { fieldError } from "../api/fieldError";
import { signInAction, type SignInActionState } from "../api/actions";
import { useAuthFormAction } from "../hooks/useAuthFormAction";
import { withNext } from "../utils/withNext";
import {
  AuthFormLinks,
  AuthScreen,
  ContinueButton,
  authInvalidFieldClassName,
  authLinkClassName,
} from "./AuthShell";
import { EmailFirstStep } from "./EmailFirstStep";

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
  const [state, formAction, pending] = useAuthFormAction(
    signInAction,
    initialState,
  );

  const links = (
    <AuthFormLinks
      prompt="Don’t have an account?"
      label="Register"
      href={withNext("/register", next)}
    />
  );

  if (step === "email") {
    return (
      <EmailFirstStep
        title="Welcome Back!"
        next={next}
        email={email}
        onEmailChange={setEmail}
        onContinue={() => setStep("password")}
        links={links}
      />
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
          error={fieldError(state.fieldErrors, "email")}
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
          error={fieldError(state.fieldErrors, "password")}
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
                    href={withNext("/check-email", next)}
                    className={authLinkClassName}
                  >
                    Resend confirmation email
                  </Link>
                </>
              )}
            </p>
          )}
          <ContinueButton pending={pending} pendingLabel="Signing in..." />
          {links}
        </div>
      </form>
    </AuthScreen>
  );
}
