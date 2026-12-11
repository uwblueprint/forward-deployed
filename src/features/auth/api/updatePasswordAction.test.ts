import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, updatePassword, getUserRole } = vi.hoisted(() => ({
  getSession: vi.fn(),
  updatePassword: vi.fn(),
  getUserRole: vi.fn(),
}));

vi.mock("@/lib/supabase/session", () => ({
  getSession: (...args: unknown[]) => getSession(...args),
}));
vi.mock("./auth", () => ({
  updatePassword: (...args: unknown[]) => updatePassword(...args),
}));
vi.mock("@/lib/user-role", () => ({
  getUserRole: (...args: unknown[]) => getUserRole(...args),
}));
vi.mock("next/headers", () => ({ headers: vi.fn(), cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

import { updatePasswordAction } from "./actions";

function form(): FormData {
  const data = new FormData();
  data.set("password", "new-password-1");
  data.set("confirmPassword", "new-password-1");
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockResolvedValue({ user: { id: "u1" } });
  updatePassword.mockResolvedValue({ ok: true, data: null });
});

describe("updatePasswordAction", () => {
  it.each([
    ["admin", "/admin/dashboard"],
    ["manager", "/admin/dashboard"],
    ["volunteer", "/dashboard"],
    [null, "/dashboard"],
  ])("sends a %s to %s after the password is changed", async (role, path) => {
    getUserRole.mockResolvedValue(role);
    await expect(updatePasswordAction({ status: "idle" }, form())).rejects.toThrow(`redirect:${path}`);
    expect(updatePassword).toHaveBeenCalledWith({
      password: "new-password-1",
      confirmPassword: "new-password-1",
    });
  });

  it("asks to start over when the reset session is gone, without changing anything", async () => {
    getSession.mockResolvedValue({ user: null });
    await expect(updatePasswordAction({ status: "idle" }, form())).resolves.toEqual({
      status: "error",
      message: "Your reset session has expired. Start over.",
    });
    expect(updatePassword).not.toHaveBeenCalled();
  });
});
