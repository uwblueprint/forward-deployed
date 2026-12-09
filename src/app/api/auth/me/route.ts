import { NextResponse } from "next/server";
import { getSession } from "@/lib/supabase/session";

// The protected route handler FOR-27 required as proof that route handlers
// enforce sessions server-side, and available for client components that
// need the current user.
export async function GET() {
  const { user } = await getSession();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ id: user.id, email: user.email });
}
