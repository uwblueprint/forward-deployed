"use client";

import { useState, type ReactNode } from "react";
import { AuthDivider, AuthScreen, ContinueButton } from "./AuthShell";
import { EmailStepField } from "./EmailStepField";
import { GoogleAuthButton } from "./GoogleAuthButton";

// Loose on purpose: something@something.tld. The server decides what is a real account.
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Step 1 of sign-in (585:2955) and sign-up (561:9235): Google, or an email to
 * carry into step 2. This step never reaches the server, so it checks the
 * address here before moving on.
 */
export function EmailFirstStep({
  title,
  topBar,
  next,
  email,
  onEmailChange,
  onContinue,
  links,
}: {
  title: string;
  topBar?: boolean;
  next?: string;
  email: string;
  onEmailChange: (email: string) => void;
  onContinue: () => void;
  links: ReactNode;
}) {
  const [error, setError] = useState<string>();

  return (
    <AuthScreen title={title} topBar={topBar}>
      <div className="flex flex-col gap-4">
        <GoogleAuthButton next={next} />
        <AuthDivider />
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!LOOKS_LIKE_EMAIL.test(email.trim())) {
              setError("Enter a valid email address.");
              return;
            }
            onContinue();
          }}
        >
          <EmailStepField
            autoComplete="email"
            placeholder="Enter email address"
            value={email}
            onChange={(event) => {
              onEmailChange(event.target.value);
              setError(undefined);
            }}
            error={error}
          />
          <div className="flex flex-col gap-2">
            <ContinueButton />
            {links}
          </div>
        </form>
      </div>
    </AuthScreen>
  );
}
