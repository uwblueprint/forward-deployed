"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isGoogleSignInAvailable } from "../utils/googleAvailability";

const GOOGLE_ERROR = "Couldn't start Google sign-in. Try again.";
const GOOGLE_OFF = "Google sign-in isn't set up here. Use your email instead.";

export function GoogleAuthButton({ next }: { next?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);

    try {
      if (!(await isGoogleSignInAvailable())) {
        setError(GOOGLE_OFF);
        setPending(false);
        return;
      }

      const supabase = createBrowserSupabaseClient();
      const callbackUrl = `${window.location.origin}/auth/callback`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: next
            ? `${callbackUrl}?next=${encodeURIComponent(next)}`
            : callbackUrl,
        },
      });

      if (oauthError) {
        // Never show Supabase's raw text.
        setError(GOOGLE_ERROR);
        setPending(false);
      }
    } catch {
      setError(GOOGLE_ERROR);
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={handleClick}
        className="h-10 w-full gap-2 bg-background px-4"
      >
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path
            fill="#FFC107"
            d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
          />
          <path
            fill="#FF3D00"
            d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
          />
          <path
            fill="#4CAF50"
            d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
          />
          <path
            fill="#1976D2"
            d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.09 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
          />
        </svg>
        Sign in with Google
      </Button>
      {error && (
        <p role="alert" className="text-body-sm leading-6 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
