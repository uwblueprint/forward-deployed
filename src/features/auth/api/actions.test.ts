import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getUserRole,
  signInWithEmail,
  signUpWithEmail,
  resendVerificationEmail,
  RedirectError,
} = vi.hoisted(() => {
  class RedirectError extends Error {
    constructor(public readonly url: string) {
      super(`redirect:${url}`);
    }
  }

  return {
    getUserRole: vi.fn(),
    signInWithEmail: vi.fn(),
    signUpWithEmail: vi.fn(),
    resendVerificationEmail: vi.fn(),
    RedirectError,
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({})),
}));

vi.mock("./auth", () => ({
  signInWithEmail,
  signUpWithEmail,
  resendVerificationEmail,
}));

vi.mock("@/lib/user-role", () => ({
  getUserRole,
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new RedirectError(url);
  }),
}));

const mockHeaders = new Map<string, string>();
const setCookie = vi.fn();

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => ({
    get: (key: string) => mockHeaders.get(key.toLowerCase()) ?? null,
  })),
  cookies: vi.fn(async () => ({ set: setCookie })),
}));

import { redirect } from "next/navigation";
import {
  resendVerificationEmailAction,
  signInAction,
  signUpAction,
} from "./actions";

/** Sign-up now redirects to /check-email on success; these tests only inspect the call. */
function ignoreRedirect(error: unknown): void {
  if (!(error instanceof RedirectError)) {
    throw error;
  }
}

function makeFormData(fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    formData.set(key, value);
  }
  return formData;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockHeaders.clear();
});

describe("signInAction", () => {
  it("returns field errors on validation failure", async () => {
    signInWithEmail.mockResolvedValue({
      ok: false,
      error: {
        type: "validation",
        fieldErrors: { email: ["Enter a valid email address."] },
      },
    });

    const result = await signInAction(
      { status: "idle" },
      makeFormData({ email: "not-an-email", password: "x" }),
    );

    expect(result).toEqual({
      status: "error",
      fieldErrors: { email: ["Enter a valid email address."] },
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("maps wrong credentials to friendly copy, never the raw Supabase text", async () => {
    signInWithEmail.mockResolvedValue({
      ok: false,
      error: {
        type: "backend",
        message: "Invalid login credentials",
        code: "invalid_credentials",
        status: 400,
      },
    });

    const result = await signInAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com", password: "wrong" }),
    );

    expect(result).toEqual({
      status: "error",
      message: "Incorrect email or password.",
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("flags an unconfirmed email and remembers it for /check-email", async () => {
    signInWithEmail.mockResolvedValue({
      ok: false,
      error: {
        type: "backend",
        message: "Email not confirmed",
        code: "email_not_confirmed",
        status: 400,
      },
    });

    const result = await signInAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com", password: "password123" }),
    );

    expect(result).toEqual({
      status: "error",
      message:
        "Confirm your email before logging in. Check your inbox for the link.",
      unconfirmed: true,
    });
    expect(setCookie).toHaveBeenCalledWith(
      "fd_pending_email",
      "person@example.com",
      expect.objectContaining({ httpOnly: true, path: "/check-email" }),
    );
  });

  it("falls back to generic copy for an unknown Supabase error", async () => {
    signInWithEmail.mockResolvedValue({
      ok: false,
      error: { type: "backend", message: 'relation "x" does not exist' },
    });

    const result = await signInAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com", password: "password123" }),
    );

    expect(result).toEqual({
      status: "error",
      message: "We couldn't log you in. Try again.",
    });
  });

  it("redirects admins to /admin/dashboard", async () => {
    const user = { id: "user-1" };
    signInWithEmail.mockResolvedValue({
      ok: true,
      data: { user, session: {} },
    });
    getUserRole.mockResolvedValue("admin");

    await expect(
      signInAction(
        { status: "idle" },
        makeFormData({ email: "admin@example.com", password: "password123" }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/admin/dashboard");
    expect(getUserRole).toHaveBeenCalledWith(user);
  });

  it("redirects managers to /admin/dashboard", async () => {
    signInWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-2" }, session: {} },
    });
    getUserRole.mockResolvedValue("manager");

    await expect(
      signInAction(
        { status: "idle" },
        makeFormData({
          email: "manager@example.com",
          password: "password123",
        }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/admin/dashboard");
  });

  it("redirects volunteers to /dashboard", async () => {
    signInWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-3" }, session: {} },
    });
    getUserRole.mockResolvedValue("volunteer");

    await expect(
      signInAction(
        { status: "idle" },
        makeFormData({
          email: "volunteer@example.com",
          password: "password123",
        }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/dashboard");
  });

  it("fails closed to /dashboard when getUserRole returns null", async () => {
    signInWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-4" }, session: {} },
    });
    getUserRole.mockResolvedValue(null);

    await expect(
      signInAction(
        { status: "idle" },
        makeFormData({ email: "person@example.com", password: "password123" }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/dashboard");
  });

  it("redirects to a safe next path instead of the role-based path", async () => {
    signInWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: {} },
    });
    getUserRole.mockResolvedValue("volunteer");

    await expect(
      signInAction(
        { status: "idle" },
        makeFormData({
          email: "person@example.com",
          password: "password123",
          next: "/settings",
        }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/settings");
  });

  it("hands an invite link back to the form instead of redirecting to the route handler", async () => {
    signInWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: {} },
    });
    getUserRole.mockResolvedValue("volunteer");

    const state = await signInAction(
      { status: "idle" },
      makeFormData({
        email: "person@example.com",
        password: "password123",
        next: "/auth/invite?token=abc%2B1",
      }),
    );

    expect(state).toEqual({ status: "redirect", to: "/auth/invite?token=abc%2B1" });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("still redirects to a page whose query mentions /auth/", async () => {
    signInWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: {} },
    });
    getUserRole.mockResolvedValue("volunteer");

    await expect(
      signInAction(
        { status: "idle" },
        makeFormData({
          email: "person@example.com",
          password: "password123",
          next: "/events?from=/auth/invite",
        }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/events?from=/auth/invite");
  });

  it("falls back to the role-based path for an unsafe next", async () => {
    signInWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: {} },
    });
    getUserRole.mockResolvedValue("admin");

    await expect(
      signInAction(
        { status: "idle" },
        makeFormData({
          email: "person@example.com",
          password: "password123",
          next: "//evil.com",
        }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/admin/dashboard");
  });

  it("redirects to /dashboard without calling getUserRole when sign-in returns no user", async () => {
    signInWithEmail.mockResolvedValue({
      ok: true,
      data: { user: null, session: {} },
    });

    await expect(
      signInAction(
        { status: "idle" },
        makeFormData({ email: "person@example.com", password: "password123" }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/dashboard");
    expect(getUserRole).not.toHaveBeenCalled();
  });
});

describe("signUpAction", () => {
  it("returns field errors on validation failure", async () => {
    signUpWithEmail.mockResolvedValue({
      ok: false,
      error: {
        type: "validation",
        fieldErrors: { email: ["Enter a valid email address."] },
      },
    });

    const result = await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "not-an-email",
        password: "short",
      }),
    );

    expect(result).toEqual({
      status: "error",
      fieldErrors: { email: ["Enter a valid email address."] },
    });
  });

  it("sends an already-registered error to /check-email, like a new address", async () => {
    signUpWithEmail.mockResolvedValue({
      ok: false,
      error: {
        type: "backend",
        message: "User already registered",
        code: "user_already_exists",
        status: 422,
      },
    });

    await expect(
      signUpAction(
        { status: "idle" },
        makeFormData({
          firstName: "Jane",
          lastName: "Doe",
          email: "taken@example.com",
          password: "password123",
        }),
      ),
    ).rejects.toThrow("redirect:/check-email");

    expect(setCookie).toHaveBeenCalledWith(
      "fd_pending_email",
      "taken@example.com",
      expect.objectContaining({ httpOnly: true, path: "/check-email" }),
    );
  });

  it("sends a taken address to /check-email like a new one, so it doesn't reveal the account", async () => {
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1", identities: [] }, session: null },
    });

    await expect(
      signUpAction(
        { status: "idle" },
        makeFormData({
          firstName: "Jane",
          lastName: "Doe",
          email: "taken@example.com",
          password: "password123",
        }),
      ),
    ).rejects.toThrow("redirect:/check-email");

    expect(setCookie).toHaveBeenCalledWith(
      "fd_pending_email",
      "taken@example.com",
      expect.objectContaining({ httpOnly: true, path: "/check-email" }),
    );
  });

  it("passes the names, email, password, and an emailRedirectTo built from the origin header", async () => {
    mockHeaders.set("origin", "https://forward-deployed.vercel.app");
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(
      {
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      },
      {
        emailRedirectTo:
          "https://forward-deployed.vercel.app/auth/callback?next=%2Fdashboard",
      },
    );
  });

  it("falls back to host + x-forwarded-proto when origin is missing", async () => {
    mockHeaders.set("x-forwarded-proto", "https");
    mockHeaders.set("host", "forward-deployed.vercel.app");
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(expect.anything(), {
      emailRedirectTo:
        "https://forward-deployed.vercel.app/auth/callback?next=%2Fdashboard",
    });
  });

  it("defaults to http for a localhost host with no x-forwarded-proto", async () => {
    mockHeaders.set("host", "localhost:3000");
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(expect.anything(), {
      emailRedirectTo: "http://localhost:3000/auth/callback?next=%2Fdashboard",
    });
  });

  it("omits emailRedirectTo when no origin or host can be determined", async () => {
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(
      {
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      },
      undefined,
    );
  });

  it("omits emailRedirectTo when the origin header is spoofed", async () => {
    mockHeaders.set("origin", "https://evil.com");
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(expect.anything(), undefined);
  });

  it("omits emailRedirectTo when the host header fallback is spoofed", async () => {
    mockHeaders.set("x-forwarded-proto", "https");
    mockHeaders.set("host", "evil.com");
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(expect.anything(), undefined);
  });

  it("does not fall through to the host fallback when the origin header is spoofed", async () => {
    mockHeaders.set("origin", "https://evil.com");
    mockHeaders.set("x-forwarded-proto", "https");
    mockHeaders.set("host", "forward-deployed.vercel.app");
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(expect.anything(), undefined);
  });

  it("omits emailRedirectTo when the origin header has embedded userinfo", async () => {
    mockHeaders.set("origin", "https://evil@forward-deployed.vercel.app");
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(expect.anything(), undefined);
  });

  it("embeds a safe next (url-encoded) in emailRedirectTo", async () => {
    mockHeaders.set("origin", "https://forward-deployed.vercel.app");
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
        next: "/auth/invite?token=abc",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(expect.anything(), {
      emailRedirectTo: `https://forward-deployed.vercel.app/auth/callback?next=${encodeURIComponent("/auth/invite?token=abc")}`,
    });
  });

  it("falls back to /dashboard in emailRedirectTo for an unsafe next", async () => {
    mockHeaders.set("origin", "https://forward-deployed.vercel.app");
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: null },
    });

    await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
        next: "//evil.com",
      }),
    ).catch(ignoreRedirect);

    expect(signUpWithEmail).toHaveBeenCalledWith(expect.anything(), {
      emailRedirectTo:
        "https://forward-deployed.vercel.app/auth/callback?next=%2Fdashboard",
    });
  });

  it("redirects to a safe next when sign-up establishes a session immediately", async () => {
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: { access_token: "token" } },
    });

    await expect(
      signUpAction(
        { status: "idle" },
        makeFormData({
          firstName: "Jane",
          lastName: "Doe",
          email: "new@example.com",
          password: "password123",
          next: "/settings",
        }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/settings");
  });

  it("hands an invite link back to the form when sign-up establishes a session", async () => {
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: { access_token: "token" } },
    });

    const state = await signUpAction(
      { status: "idle" },
      makeFormData({
        firstName: "Jane",
        lastName: "Doe",
        email: "new@example.com",
        password: "password123",
        next: "/auth/invite?token=abc",
      }),
    );

    expect(state).toEqual({ status: "redirect", to: "/auth/invite?token=abc" });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("redirects to /dashboard when sign-up establishes a session", async () => {
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1" }, session: { access_token: "token" } },
    });

    await expect(
      signUpAction(
        { status: "idle" },
        makeFormData({
          firstName: "Jane",
          lastName: "Doe",
          email: "new@example.com",
          password: "password123",
        }),
      ),
    ).rejects.toThrow(RedirectError);

    expect(redirect).toHaveBeenCalledWith("/dashboard");
  });

  it("remembers the email and redirects to /check-email when there is no session", async () => {
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: {
        user: { id: "user-1", identities: [{ id: "identity-1" }] },
        session: null,
      },
    });

    await expect(
      signUpAction(
        { status: "idle" },
        makeFormData({
          firstName: "Jane",
          lastName: "Doe",
          email: "new@example.com",
          password: "password123",
        }),
      ),
    ).rejects.toThrow("redirect:/check-email");

    expect(setCookie).toHaveBeenCalledWith(
      "fd_pending_email",
      "new@example.com",
      expect.objectContaining({ httpOnly: true, path: "/check-email" }),
    );
    expect(redirect).toHaveBeenCalledWith("/check-email");
  });

  it("keeps a safe next on /check-email so a resend still leads there", async () => {
    signUpWithEmail.mockResolvedValue({
      ok: true,
      data: { user: { id: "user-1", identities: [] }, session: null },
    });

    await expect(
      signUpAction(
        { status: "idle" },
        makeFormData({
          firstName: "Jane",
          lastName: "Doe",
          email: "new@example.com",
          password: "password123",
          next: "/auth/invite?token=abc",
        }),
      ),
    ).rejects.toThrow(
      "redirect:/check-email?next=%2Fauth%2Finvite%3Ftoken%3Dabc",
    );
  });
});

describe("resendVerificationEmailAction", () => {
  it("returns field errors on validation failure", async () => {
    resendVerificationEmail.mockResolvedValue({
      ok: false,
      error: {
        type: "validation",
        fieldErrors: { email: ["Enter a valid email address."] },
      },
    });

    const result = await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({ email: "not-an-email" }),
    );

    expect(result).toEqual({
      status: "error",
      fieldErrors: { email: ["Enter a valid email address."] },
    });
  });

  it("returns the generic success message on a true success", async () => {
    resendVerificationEmail.mockResolvedValue({ ok: true, data: null });

    const result = await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com" }),
    );

    expect(result).toEqual({
      status: "success",
      message:
        "If an account exists and needs verification, we've sent a new confirmation email.",
    });
  });

  it("returns the same generic success message when the call suppressed an error", async () => {
    resendVerificationEmail.mockResolvedValue({ ok: true, data: null });

    const result = await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({ email: "unknown@example.com" }),
    );

    expect(result).toEqual({
      status: "success",
      message:
        "If an account exists and needs verification, we've sent a new confirmation email.",
    });
  });

  it("maps a rate-limit error to friendly copy", async () => {
    resendVerificationEmail.mockResolvedValue({
      ok: false,
      error: {
        type: "backend",
        message: "Email rate limit exceeded",
        code: "over_email_send_rate_limit",
        status: 429,
      },
    });

    const result = await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com" }),
    );

    expect(result).toEqual({
      status: "error",
      message: "Too many attempts. Wait a minute, then try again.",
    });
  });

  it("builds emailRedirectTo from the origin header", async () => {
    mockHeaders.set("origin", "https://forward-deployed.vercel.app");
    resendVerificationEmail.mockResolvedValue({ ok: true, data: null });

    await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com" }),
    );

    expect(resendVerificationEmail).toHaveBeenCalledWith(
      { email: "person@example.com" },
      {
        emailRedirectTo:
          "https://forward-deployed.vercel.app/auth/callback?next=%2Fdashboard",
      },
    );
  });

  it("embeds a safe next (url-encoded) in emailRedirectTo", async () => {
    mockHeaders.set("origin", "https://forward-deployed.vercel.app");
    resendVerificationEmail.mockResolvedValue({ ok: true, data: null });

    await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({
        email: "person@example.com",
        next: "/auth/invite?token=abc",
      }),
    );

    expect(resendVerificationEmail).toHaveBeenCalledWith(
      { email: "person@example.com" },
      {
        emailRedirectTo: `https://forward-deployed.vercel.app/auth/callback?next=${encodeURIComponent("/auth/invite?token=abc")}`,
      },
    );
  });

  it("falls back to /dashboard in emailRedirectTo for an unsafe next", async () => {
    mockHeaders.set("origin", "https://forward-deployed.vercel.app");
    resendVerificationEmail.mockResolvedValue({ ok: true, data: null });

    await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com", next: "//evil.com" }),
    );

    expect(resendVerificationEmail).toHaveBeenCalledWith(
      { email: "person@example.com" },
      {
        emailRedirectTo:
          "https://forward-deployed.vercel.app/auth/callback?next=%2Fdashboard",
      },
    );
  });

  it("omits emailRedirectTo when no origin or host can be determined", async () => {
    resendVerificationEmail.mockResolvedValue({ ok: true, data: null });

    await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com" }),
    );

    expect(resendVerificationEmail).toHaveBeenCalledWith(
      { email: "person@example.com" },
      undefined,
    );
  });

  it("omits emailRedirectTo when the origin header is spoofed", async () => {
    mockHeaders.set("origin", "https://evil.com");
    resendVerificationEmail.mockResolvedValue({ ok: true, data: null });

    await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com" }),
    );

    expect(resendVerificationEmail).toHaveBeenCalledWith(
      { email: "person@example.com" },
      undefined,
    );
  });

  it("omits emailRedirectTo when the host header fallback is spoofed", async () => {
    mockHeaders.set("x-forwarded-proto", "https");
    mockHeaders.set("host", "evil.com");
    resendVerificationEmail.mockResolvedValue({ ok: true, data: null });

    await resendVerificationEmailAction(
      { status: "idle" },
      makeFormData({ email: "person@example.com" }),
    );

    expect(resendVerificationEmail).toHaveBeenCalledWith(
      { email: "person@example.com" },
      undefined,
    );
  });
});
