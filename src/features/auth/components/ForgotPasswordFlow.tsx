"use client";

import { useActionState, useState } from "react";
import { ArrowRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/common/forms";
import { fieldError } from "../api/fieldError";
import {
  requestPasswordResetAction,
  updatePasswordAction,
  verifyResetCodeAction,
  type ResetFlowActionState,
} from "../api/actions";
import { AuthScreen } from "./AuthShell";
import { ResendButton } from "./ResendButton";

const initialState: ResetFlowActionState = { status: "idle" };

const submitClassName = "h-10 w-full gap-2 px-4";

function FormMessage({ state }: { state: ResetFlowActionState }) {
  if (state.status !== "error" || !state.message) {
    return null;
  }

  return (
    <p role="alert" className="text-body-sm text-destructive">
      {state.message}
    </p>
  );
}

/**
 * Figma "Reset password" row: email (585:1468), code (585:3816), new password
 * (585:3892), invalid email (585:3589). "Back" on a later step starts over.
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
        <form action={requestAction} className="flex flex-col gap-6">
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="Email"
            hideLabel={!emailError}
            requiredMark={Boolean(emailError)}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={emailError}
          />
          <FormMessage state={requestState} />
          <Button
            type="submit"
            disabled={requestPending}
            className={submitClassName}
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
            <FormField
              label="Code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={10}
              requiredMark
              autoFocus
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, ""))
              }
              error={codeError}
              className="h-[69px] max-w-[240px] text-center font-mono text-2xl tracking-[0.5em] md:text-2xl"
            />
            <ResendButton action={requestPasswordResetAction} email={email} />
          </div>
          <FormMessage state={verifyState} />
          <Button
            type="submit"
            disabled={verifyPending || code.length === 0}
            className={submitClassName}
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
    <AuthScreen
      title="Reset Password"
      description="Enter your new password."
      back={{ onClick: onStartOver }}
    >
      <form action={updateAction} className="flex flex-col gap-6">
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Password"
          requiredMark
          error={passwordError}
        />
        <FormField
          label="Verify Password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          placeholder="Password"
          requiredMark
          error={confirmPasswordError}
        />
        <FormMessage state={updateState} />
        <Button
          type="submit"
          disabled={updatePending}
          className={submitClassName}
        >
          {updatePending ? "Resetting password..." : "Reset password"}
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
