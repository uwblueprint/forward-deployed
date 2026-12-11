import { Suspense } from "react";
import { SignUpForm } from "@/features/auth";
import { firstSearchParam } from "@/lib/safe-redirect";

async function RegisterForm({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return <SignUpForm next={firstSearchParam(next)} />;
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <Suspense>
      <RegisterForm searchParams={searchParams} />
    </Suspense>
  );
}
