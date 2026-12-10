import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signInAction = vi.fn();
const signInWithOAuth = vi.fn();

vi.mock("../api/actions", () => ({
  signInAction: (...args: unknown[]) => signInAction(...args),
}));

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => ({
    auth: { signInWithOAuth: (...args: unknown[]) => signInWithOAuth(...args) },
  }),
}));

import { SignInForm } from "./SignInForm";

beforeEach(() => {
  signInAction.mockReset();
  signInWithOAuth.mockReset();
  signInWithOAuth.mockResolvedValue({ error: null });
});

async function goToPasswordStep(
  user: ReturnType<typeof userEvent.setup>,
  email = "person@example.com",
) {
  await user.type(screen.getByLabelText("Email"), email);
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByLabelText("Password");
}

describe("SignInForm", () => {
  it("starts on the email step with Google sign-in", () => {
    render(<SignInForm />);

    expect(
      screen.getByRole("heading", { name: "Welcome Back!" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "placeholder",
      "Enter email address",
    );
    expect(
      screen.getByRole("button", { name: "Sign in with Google" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("stays on the email step until the address looks like an email", async () => {
    const user = userEvent.setup();
    render(<SignInForm />);

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    // Figma 585:3589: the label reads "Invalid Email" and the field is marked invalid.
    expect(screen.getByLabelText("Invalid Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Invalid Email")).toHaveAccessibleDescription(
      "Enter a valid email address.",
    );

    await user.type(screen.getByLabelText("Invalid Email"), "not-an-email");
    expect(screen.queryByText("Enter a valid email address.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).not.toHaveAttribute("aria-invalid");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("links to forgot password and register", () => {
    render(<SignInForm />);

    expect(
      screen.getByRole("link", { name: "Forgot Password" }),
    ).toHaveAttribute("href", "/forgot-password");
    expect(screen.getByRole("link", { name: "Register" })).toHaveAttribute(
      "href",
      "/register",
    );
  });

  it("carries the email to the password step and back", async () => {
    const user = userEvent.setup();
    render(<SignInForm />);

    await goToPasswordStep(user, "person@example.com");

    expect(
      screen.getByRole("heading", { name: "Welcome back!" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("person@example.com");

    await user.click(screen.getByRole("button", { name: "Back" }));

    expect(
      screen.getByRole("heading", { name: "Welcome Back!" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("person@example.com");
  });

  it("submits email and password to the sign-in action", async () => {
    signInAction.mockResolvedValue({ status: "idle" });

    const user = userEvent.setup();
    render(<SignInForm />);

    await goToPasswordStep(user, "person@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(signInAction).toHaveBeenCalledTimes(1);
    const formData = signInAction.mock.calls[0][1] as FormData;
    expect(formData.get("email")).toBe("person@example.com");
    expect(formData.get("password")).toBe("password123");
  });

  it("includes an empty hidden next field when no next is passed", async () => {
    const user = userEvent.setup();
    render(<SignInForm />);
    await goToPasswordStep(user, "person@example.com");

    expect(document.querySelector('input[name="next"]')).toHaveValue("");
  });

  it("includes the next value in a hidden field and forwards it to register", async () => {
    const user = userEvent.setup();
    render(<SignInForm next="/auth/invite?token=abc" />);
    await goToPasswordStep(user, "person@example.com");

    expect(document.querySelector('input[name="next"]')).toHaveValue(
      "/auth/invite?token=abc",
    );
    expect(screen.getByRole("link", { name: "Register" })).toHaveAttribute(
      "href",
      `/register?next=${encodeURIComponent("/auth/invite?token=abc")}`,
    );
  });

  it("passes next through to the Google sign-in button", async () => {
    const user = userEvent.setup();
    render(<SignInForm next="/auth/invite?token=abc" />);

    await user.click(
      screen.getByRole("button", { name: "Sign in with Google" }),
    );

    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/auth/invite?token=abc")}`,
      },
    });
  });

  it("shows field errors from the returned state", async () => {
    signInAction.mockResolvedValue({
      status: "error",
      fieldErrors: {
        email: ["Enter a valid email address."],
        password: ["Password is required."],
      },
    });

    const user = userEvent.setup();
    render(<SignInForm />);

    await goToPasswordStep(user);
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("Enter a valid email address."),
    ).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();

    const emailInput = screen.getByLabelText("Email");
    const passwordInput = screen.getByLabelText("Password");
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(emailInput).toHaveAttribute("aria-describedby", "email-error");
    expect(passwordInput).toHaveAttribute("aria-invalid", "true");
    expect(passwordInput).toHaveAttribute("aria-describedby", "password-error");
  });

  it("shows the wrong-password message from the returned state", async () => {
    signInAction.mockResolvedValue({
      status: "error",
      message: "Incorrect email or password.",
    });

    const user = userEvent.setup();
    render(<SignInForm />);

    await goToPasswordStep(user, "person@example.com");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Incorrect email or password.",
    );
  });

  it("links to /check-email when the email isn't confirmed", async () => {
    signInAction.mockResolvedValue({
      status: "error",
      message:
        "Confirm your email before logging in. Check your inbox for the link.",
      unconfirmed: true,
    });

    const user = userEvent.setup();
    render(<SignInForm />);

    await goToPasswordStep(user, "person@example.com");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByRole("link", { name: "Resend confirmation email" }),
    ).toHaveAttribute("href", "/check-email");
  });

  it("keeps next on the resend link", async () => {
    signInAction.mockResolvedValue({
      status: "error",
      message:
        "Confirm your email before logging in. Check your inbox for the link.",
      unconfirmed: true,
    });

    const user = userEvent.setup();
    render(<SignInForm next="/auth/invite?token=abc" />);

    await goToPasswordStep(user, "person@example.com");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByRole("link", { name: "Resend confirmation email" }),
    ).toHaveAttribute(
      "href",
      "/check-email?next=%2Fauth%2Finvite%3Ftoken%3Dabc",
    );
  });

  it("drops the resend link once the email is changed", async () => {
    signInAction.mockResolvedValue({
      status: "error",
      message:
        "Confirm your email before logging in. Check your inbox for the link.",
      unconfirmed: true,
    });

    const user = userEvent.setup();
    render(<SignInForm />);

    await goToPasswordStep(user, "person@example.com");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("link", { name: "Resend confirmation email" });

    await user.type(screen.getByLabelText("Email"), "x");

    expect(
      screen.queryByRole("link", { name: "Resend confirmation email" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the email value after a failed submission", async () => {
    signInAction.mockResolvedValue({
      status: "error",
      message: "Incorrect email or password.",
    });

    const user = userEvent.setup();
    render(<SignInForm />);

    await goToPasswordStep(user, "person@example.com");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await screen.findByText("Incorrect email or password.");

    expect(screen.getByLabelText("Email")).toHaveValue("person@example.com");
  });

  it("includes the next value in a hidden field and forwards it to register", async () => {
    const user = userEvent.setup();
    render(<SignInForm next="/auth/invite?token=abc" />);

    expect(screen.getByRole("link", { name: "Register" })).toHaveAttribute(
      "href",
      `/register?next=${encodeURIComponent("/auth/invite?token=abc")}`,
    );

    await goToPasswordStep(user);

    expect(document.querySelector('input[name="next"]')).toHaveValue(
      "/auth/invite?token=abc",
    );
  });

  it("disables the submit button and changes its text while pending", async () => {
    let resolveAction: (value: { status: "idle" }) => void = () => {};
    signInAction.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAction = resolve;
        }),
    );

    const user = userEvent.setup();
    render(<SignInForm />);

    await goToPasswordStep(user);
    await user.click(screen.getByRole("button", { name: "Continue" }));

    const button = screen.getByRole("button", { name: "Signing in..." });
    expect(button).toBeDisabled();

    await act(async () => {
      resolveAction({ status: "idle" });
    });
  });
});
