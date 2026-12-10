"use client";

import { useActionState, useState } from "react";
import { ArrowRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/common/forms";
import { cn } from "@/lib/utils";
import { fieldError } from "../api/fieldError";
import {
  requestPasswordResetAction,
  updatePasswordAction,
  verifyResetCodeAction,
  type ResetFlowActionState,
} from "../api/actions";
import {
  AuthScreen,
  authInvalidFieldClassName,
  authLinkClassName,
} from "./AuthShell";
import { CodeInput } from "./CodeInput";
import { EmailStepField } from "./EmailStepField";
import { ResendButton } from "./ResendButton";

const initialState: ResetFlowActionState = { status: "idle" };

/**
 * Supabase Auth mails six-digit codes (`otp_length` in supabase/config.toml).
 * Figma draws four boxes as a sketch; the boxes follow the real code length.
 */
const RESET_CODE_LENGTH = 6;

function FormMessage({
  state,
  onStartOver,
}: {
  state: ResetFlowActionState;
  /** A way back to the email step, for steps that have no Back button. */
  onStartOver?: () => void;
}) {
  if (state.status !== "error" || !state.message) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <p role="alert" className="text-body-sm text-danger">
        {state.message}
      </p>
      {onStartOver && (
        <button
          type="button"
          onClick={onStartOver}
          className={cn("text-body-sm", authLinkClassName)}
        >
          Start over
        </button>
      )}
    </div>
  );
}

/**
 * Figma "Reset password" row: email (585:1468), code (585:3816), new password
 * (585:3892), invalid email (585:3589). "Back" on the code step starts over;
 * the new-password step has no Back, as drawn.
 */
function ForgotPasswordFlowInner({
  onStartOver,
}: {
  onStartOver: () => void;
}) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");

  const [requestState, requestAction, requestPending] = useActionState(
    requestPasswordResetAction,
    initialState,
  );
  const [verifyState, verifyAction, verifyPending] = useActionState(
    verifyResetCodeAction,
    initialState,
  );
  const [updateState, updateAction, updatePending] = useActionState(
    updatePasswordAction,
    initialState,
  );

  const step =
    verifyState.status === "success"
      ? "password"
      : requestState.status === "success"
        ? "code"
        : "email";

  if (step === "email") {
    const emailError = fieldError(requestState.fieldErrors, "email");

    return (
      <AuthScreen
        title="Reset Password"
        description="Enter your email to reset your password."
        back={{ href: "/login" }}
      >
        {/* noValidate: the browser's own bubble would replace the drawn invalid state. */}
        <form noValidate action={requestAction} className="flex flex-col gap-6">
          <EmailStepField
            autoComplete="email"
            placeholder="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={emailError}
          />
          <FormMessage state={requestState} />
          <Button
            type="submit"
            size="lg"
            disabled={requestPending}
            className="w-full"
          >
            {requestPending ? "Sending code..." : "Continue"}
            {!requestPending && <ArrowRightIcon />}
          </Button>
        </form>
      </AuthScreen>
    );
  }

  if (step === "code") {
    const codeError = fieldError(verifyState.fieldErrors, "code");

    return (
      <AuthScreen
        title="Reset Password"
        description={`Code sent to ${email}`}
        back={{ onClick: onStartOver }}
      >
        <form action={verifyAction} className="flex flex-col gap-6">
          <input type="hidden" name="email" value={email} />
          <div className="flex flex-col gap-1.5">
            <CodeInput
              length={RESET_CODE_LENGTH}
              name="code"
              label="Code"
              requiredMark
              autoFocus
              onChange={setCode}
              error={codeError}
            />
            <ResendButton action={requestPasswordResetAction} email={email} />
          </div>
          <FormMessage state={verifyState} />
          <Button
            type="submit"
            size="lg"
            disabled={verifyPending || code.length < RESET_CODE_LENGTH}
            className="w-full"
          >
            {verifyPending ? "Verifying..." : "Continue"}
            {!verifyPending && <ArrowRightIcon />}
          </Button>
        </form>
      </AuthScreen>
    );
  }

  const passwordError = fieldError(updateState.fieldErrors, "password");
  const confirmPasswordError = fieldError(
    updateState.fieldErrors,
    "confirmPassword",
  );

  return (
    <AuthScreen title="Reset Password" description="Enter your new password.">
      <form action={updateAction} className="flex flex-col gap-6">
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Password"
          requiredMark
          autoFocus
          error={passwordError}
          className={authInvalidFieldClassName}
        />
        <FormField
          label="Verify Password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          placeholder="Password"
          requiredMark
          error={confirmPasswordError}
          className={authInvalidFieldClassName}
        />
        <FormMessage state={updateState} onStartOver={onStartOver} />
        <Button
          type="submit"
          size="lg"
          disabled={updatePending}
          className="w-full"
        >
          {updatePending ? "Resetting password..." : "Continue"}
          {!updatePending && <ArrowRightIcon />}
        </Button>
      </form>
    </AuthScreen>
  );
}

export function ForgotPasswordFlow() {
  const [resetKey, setResetKey] = useState(0);

  return (
    <ForgotPasswordFlowInner
      key={resetKey}
      onStartOver={() => setResetKey((key) => key + 1)}
    />
  );
}
