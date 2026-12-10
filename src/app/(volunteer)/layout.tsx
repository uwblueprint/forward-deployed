import { Suspense } from "react";
import { LoadingState } from "@/components/common/states";
import {
  AccountMenu,
  VolunteerShell,
  accountIdentity,
} from "@/components/common/navigation";
import { requireRole, signOutAction } from "@/features/auth";
import { getMyAvatarPath, getMyName } from "@/features/volunteers";
import { publicFileUrl } from "@/lib/storage";
import { getCurrentUser } from "@/lib/supabase/require-user";

async function RequireRole({ children }: { children: React.ReactNode }) {
  // Volunteer area policy (volunteer only) is pending team confirmation.
  await requireRole("volunteer");

  return children;
}

// Cached per request, so this reuses the lookup requireRole already made.
async function VolunteerAccount() {
  const user = await getCurrentUser();
  if (!user) return null;
  const [avatarPath, name] = await Promise.all([getMyAvatarPath(), getMyName()]);
  // The saved name, so a rename in Settings shows here too.
  const identity = accountIdentity(
    name
      ? { email: user.email, user_metadata: { first_name: name.firstName, last_name: name.lastName } }
      : user,
  );

  return (
    <AccountMenu
      {...identity}
      avatarSrc={publicFileUrl("avatars", avatarPath)}
      onSignOut={signOutAction}
    />
  );
}

// Server component: route-level auth checks belong here, not inside VolunteerShell.
// Loading, error, and not-found UI for every volunteer page lives beside this file
// (loading.tsx, error.tsx, not-found.tsx) and renders inside the shell.
// `settings` is the @settings slot: /profile opened from inside the app renders
// there as the Figma Settings modal, over the current page (an intercepted
// route). A direct visit or refresh renders the standalone profile page instead.
export default function VolunteerLayout({
  children,
  settings,
}: {
  children: React.ReactNode;
  settings: React.ReactNode;
}) {
  return (
    // loading.tsx sits inside this layout, so it cannot cover the auth check itself.
    <Suspense fallback={<LoadingState />}>
      <RequireRole>
        <VolunteerShell account={<VolunteerAccount />}>
          {children}
          {settings}
        </VolunteerShell>
      </RequireRole>
    </Suspense>
  );
}
