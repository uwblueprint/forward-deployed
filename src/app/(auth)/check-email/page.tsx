import { Suspense } from "react";
import { CheckEmailPanel, getPendingEmail } from "@/features/auth";
import { getSafeRedirectPath } from "@/lib/safe-redirect";

async function PendingEmailPanel({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const [email, { next }] = await Promise.all([
    getPendingEmail(),
    searchParams,
  ]);
  // Drop anything that isn't a same-site path before it reaches links or the resend.
  const safeNext = getSafeRedirectPath(next, "") || undefined;
  return <CheckEmailPanel email={email} next={safeNext} />;
}

export default function CheckEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <Suspense>
      <PendingEmailPanel searchParams={searchParams} />
    </Suspense>
  );
}
