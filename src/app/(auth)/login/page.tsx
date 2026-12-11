import { Suspense } from "react";
import { SignInForm } from "@/features/auth";
import { firstSearchParam } from "@/lib/safe-redirect";

async function LoginForm({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return <SignInForm next={firstSearchParam(next)} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <Suspense>
      <LoginForm searchParams={searchParams} />
    </Suspense>
  );
}
