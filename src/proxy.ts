import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isProtectedPath } from "@/features/auth";
import { STAFF_ROLES } from "@/lib/roles";
import { getSupabaseEnv } from "@/lib/supabase/env";

/** Who may open a staff path: settings are admin-only, the rest of /admin is for admins and managers. */
function staffRolesForPath(pathname: string): readonly string[] | null {
  const under = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  if (under("/admin/settings")) return ["admin"];
  if (under("/admin")) return STAFF_ROLES;
  return null;
}

/**
 * Convenience layer only, not the security gate: it refreshes the Supabase
 * session cookie on every matched request, redirects unauthenticated
 * requests away from protected paths early, and answers staff paths with the
 * not-found page for someone signed in without the role. Pages and route
 * handlers must still enforce access themselves (see requireUser/requireRole).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const { url, anonKey } = getSupabaseEnv();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The root page also sends a signed-out visitor to /login, but it streams, so its
  // redirect arrives inside a 200 page. Doing it here gives a real HTTP redirect.
  const { pathname } = request.nextUrl;

  if (!user && (pathname === "/" || isProtectedPath(pathname))) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // The admin layouts and pages refuse a wrong role with notFound() too, but
  // only once they render: pages render alongside the layout, so their
  // static parts still reach the visitor, the status stays 200, and in dev
  // the refused layout stops Next from validating the page ("Could not
  // validate `instant`"). Refusing here means none of it renders. Same
  // lookup as requireRole: a query error or no membership is not staff.
  const staffRoles = user ? staffRolesForPath(pathname) : null;
  if (user && staffRoles) {
    const { data: membership } = await supabase
      .from("memberships")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!membership || !staffRoles.includes(membership.role)) {
      const notFound = NextResponse.rewrite(new URL("/_not-found", request.url));
      // Keep a refreshed session.
      response.cookies.getAll().forEach((cookie) => notFound.cookies.set(cookie));
      return notFound;
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
