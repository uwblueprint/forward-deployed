import { ErrorState } from "@/components/common/states";
import { buttonVariants } from "@/components/ui/button";
import { AuthScreen } from "@/features/auth";
import { Suspense } from "react";
import Link from "next/link";
import { resolveErrorMessage } from "./messages";

async function ErrorMessage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;

  return <p>{resolveErrorMessage(reason)}</p>;
}

export default function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  return (
    <AuthScreen title="Something went wrong" back={{ href: "/login" }}>
      <ErrorState
        title="This link didn't work"
        description={
          <Suspense>
            <ErrorMessage searchParams={searchParams} />
          </Suspense>
        }
        className="bg-background"
        action={
          <>
            <Link href="/login" className={buttonVariants()}>
              Back to login
            </Link>
            <Link
              href="/register"
              className={buttonVariants({ variant: "outline" })}
            >
              Create an account
            </Link>
          </>
        }
      />
    </AuthScreen>
  );
}
