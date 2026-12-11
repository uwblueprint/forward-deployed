import { useActionState, useEffect } from "react";

/**
 * useActionState for sign-in and sign-up. An invite link comes back to be
 * loaded in full (see redirectAfterAuth); the form stays pending until the
 * browser leaves.
 */
export function useAuthFormAction<State extends { status: string; to?: string }>(
  action: (state: Awaited<State>, formData: FormData) => Promise<State>,
  initialState: Awaited<State>,
) {
  const [state, formAction, actionPending] = useActionState(action, initialState);
  const redirectTo = state.status === "redirect" ? state.to : undefined;
  useEffect(() => {
    if (redirectTo) window.location.assign(redirectTo);
  }, [redirectTo]);

  return [state, formAction, actionPending || Boolean(redirectTo)] as const;
}
