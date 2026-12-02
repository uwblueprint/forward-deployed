import { Suspense } from "react";
import { CheckEmailPanel, getPendingEmail } from "@/features/auth";

async function PendingEmailPanel() {
  const email = await getPendingEmail();
  return <CheckEmailPanel email={email} />;
}

export default function CheckEmailPage() {
  return (
    <Suspense>
      <PendingEmailPanel />
    </Suspense>
  );
}
