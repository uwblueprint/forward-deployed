import { cache } from "react";
import { redirect } from "next/navigation";
import { getSession } from "./session";

/**
 * The signed-in user, read once per render pass (`cache()`), since a layout
 * and its page can both ask. A route handler gets its own scope per request.
 */
export const getCurrentUser = cache(async () => (await getSession()).user);

/**
 * Must be called inside any server component that renders protected content,
 * before that content is created — layouts render in parallel with their
 * pages, so a check in a layout cannot gate what a page returns.
 */
export async function requireUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}
