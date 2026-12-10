import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/env", () => ({
  getSupabaseEnv: () => ({ url: "http://supabase.test", anonKey: "anon" }),
}));

import { isGoogleSignInAvailable } from "./googleAvailability";

function settingsResponse(body: unknown, ok = true) {
  return vi.fn(async () => ({ ok, json: async () => body }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isGoogleSignInAvailable", () => {
  it("reads the project's public auth settings", async () => {
    const fetchMock = settingsResponse({ external: { google: true } });
    vi.stubGlobal("fetch", fetchMock);

    await expect(isGoogleSignInAvailable()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("http://supabase.test/auth/v1/settings", { headers: { apikey: "anon" } });
  });

  it("is false when Google is switched off", async () => {
    vi.stubGlobal("fetch", settingsResponse({ external: { google: false } }));
    await expect(isGoogleSignInAvailable()).resolves.toBe(false);
  });

  it("does not block sign-in when the settings can't be read", async () => {
    vi.stubGlobal("fetch", settingsResponse({}, false));
    await expect(isGoogleSignInAvailable()).resolves.toBe(true);

    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    await expect(isGoogleSignInAvailable()).resolves.toBe(true);
  });
});
