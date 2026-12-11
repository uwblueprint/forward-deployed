import { Suspense } from "react";
import {
  AccountMenu,
  AdminShell,
  AppShellSkeleton,
  accountIdentity,
} from "@/components/common/navigation";
import { requireRole, signOutAction } from "@/features/auth";
import { getUserRole } from "@/lib/user-role";
import { getCurrentUser } from "@/lib/supabase/require-user";

async function AdminArea({ children }: { children: React.ReactNode }) {
  // Admin area policy (admin + manager) is pending team confirmation.
  // src/proxy.ts already answers other roles with the not-found page before
  // anything here renders; this check stays as the second line.
  const user = await requireRole(["admin", "manager"]);
  // Cached per request, so this reuses requireRole's lookup.
  const role = await getUserRole(user);

  return (
    <AdminShell account={<AdminAccount />} isAdmin={role === "admin"}>
      {children}
    </AdminShell>
  );
}

// Cached per request, so this reuses the lookup requireRole already made.
async function AdminAccount() {
  const user = await getCurrentUser();
  if (!user) return null;

  return <AccountMenu {...accountIdentity(user)} onSignOut={signOutAction} />;
}

// Server component: route-level auth checks belong here, not inside AdminShell.
// Loading, error and not-found UI for the pages renders inside the shell; this
// fallback only covers the role check itself, and shows no links until it passes.
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AdminArea>{children}</AdminArea>
    </Suspense>
  );
}
