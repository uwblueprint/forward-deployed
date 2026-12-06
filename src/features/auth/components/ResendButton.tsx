"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import type { ResetFlowActionState } from "../api/actions";

export const RESEND_COOLDOWN_SECONDS = 30;

type ResendAction = (
  prevState: ResetFlowActionState,
  formData: FormData,
) => Promise<ResetFlowActionState>;

type ResendButtonProps = {
  /** Server Action that resends; reads `email` from the form data. */
  action: ResendAction;
  email: string;
  /** Where the confirmation link should lead after confirming (e.g. an invite). */
  next?: string;
  label?: string;
  /** Start counting down on mount, because an email was just sent. */
  startWithCooldown?: boolean;
  cooldownSeconds?: number;
};

const initialState: ResetFlowActionState = { status: "idle" };

const REQUEST_FAILED =
  "We couldn't send the email. Check your connection and try again.";

/**
 * "Resend in 30s" link-style button from Figma 585:3881. Disabled while the
 * cooldown runs; a successful resend restarts it. Has its own action state so
 * a failed resend never resets the surrounding flow, and it's a plain
 * type="button" (not a form) so it can sit inside another form.
 *
 * Its state belongs to one address: callers whose address can change key it
 * by that address, so feedback and cooldown never carry over to another.
 */
export function ResendButton({
  action,
  email,
  next,
  label = "Resend",
  startWithCooldown = true,
  cooldownSeconds = RESEND_COOLDOWN_SECONDS,
}: ResendButtonProps) {
  const [secondsLeft, setSecondsLeft] = useState(
    startWithCooldown ? cooldownSeconds : 0,
  );

  const [state, formAction, pending] = useActionState(
    async (
      prevState: ResetFlowActionState,
      formData: FormData,
    ): Promise<ResetFlowActionState> => {
      let result: ResetFlowActionState;
      try {
        result = await action(prevState, formData);
      } catch {
        // A failed request (e.g. offline) would otherwise reach the error boundary.
        return { status: "error", message: REQUEST_FAILED };
      }
      if (result.status === "success") {
        setSecondsLeft(cooldownSeconds);
      }
      return result;
    },
    initialState,
  );

  useEffect(() => {
    if (secondsLeft <= 0) {
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const coolingDown = secondsLeft > 0;
  const error =
    state.status === "error"
      ? (state.message ?? state.fieldErrors?.email?.[0])
      : undefined;

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => {
          const formData = new FormData();
          formData.set("email", email);
          if (next) formData.set("next", next);
          startTransition(() => formAction(formData));
        }}
        disabled={pending || coolingDown}
        className="self-start text-body-sm font-medium text-brand hover:underline disabled:cursor-default disabled:no-underline"
      >
        {pending
          ? "Sending..."
          : coolingDown
            ? `${label} in ${secondsLeft}s`
            : label}
      </button>
      {state.status === "success" && state.message && (
        <p role="status" className="text-body-sm text-success">
          {state.message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-body-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
