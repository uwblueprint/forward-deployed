import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signUpAction = vi.fn();
const signInWithOAuth = vi.fn();

vi.mock("../api/actions", () => ({
  signUpAction: (...args: unknown[]) => signUpAction(...args),
}));

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => ({
    auth: { signInWithOAuth: (...args: unknown[]) => signInWithOAuth(...args) },
  }),
}));

import { SignUpForm } from "./SignUpForm";

beforeEach(() => {
  signUpAction.mockReset();
  signInWithOAuth.mockReset();
  signInWithOAuth.mockResolvedValue({ error: null });
});

async function goToDetailsStep(
  user: ReturnType<typeof userEvent.setup>,
  email = "person@example.com",
) {
  await user.type(screen.getByLabelText("Email"), email);
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByLabelText("Password");
}

describe("SignUpForm", () => {
  it("starts on the email step with Google sign-up", () => {
    render(<SignUpForm />);

    expect(
      screen.getByRole("heading", { name: "Create an account" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign in with Google" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("stays on the email step until the address looks like an email", async () => {
    const user = userEvent.setup();
    render(<SignUpForm />);

    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(screen.getByLabelText("Invalid Email")).toHaveAccessibleDescription(
      "Enter a valid email address.",
    );
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Invalid Email"), "jane@example.com");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("jane@example.com");
  });

  it("links to login and forgot password", () => {
    render(<SignUpForm />);

    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(
      screen.getByRole("link", { name: "Forgot Password" }),
    ).toHaveAttribute("href", "/forgot-password");
  });

  it("renders the firstName, lastName, email, and password fields on the details step", async () => {
    const user = userEvent.setup();
    render(<SignUpForm />);

    await goToDetailsStep(user, "jane@example.com");

    expect(screen.getByLabelText("First name")).toBeInTheDocument();
    expect(screen.getByLabelText("Last name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("jane@example.com");
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });

  it("submits the details to the sign-up action", async () => {
    signUpAction.mockResolvedValue({ status: "idle" });

    const user = userEvent.setup();
    render(<SignUpForm />);

    await goToDetailsStep(user, "jane@example.com");
    await user.type(screen.getByLabelText("First name"), "Jane");
    await user.type(screen.getByLabelText("Last name"), "Doe");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(signUpAction).toHaveBeenCalledTimes(1);
    const formData = signUpAction.mock.calls[0][1] as FormData;
    expect(Object.fromEntries(formData)).toMatchObject({
      firstName: "Jane",
      lastName: "Doe",
      email: "jane@example.com",
      password: "password123",
    });
  });

  it("includes an empty hidden next field when no next is passed", async () => {
    const user = userEvent.setup();
    render(<SignUpForm />);
    await goToDetailsStep(user, "person@example.com");

    expect(document.querySelector('input[name="next"]')).toHaveValue("");
  });

  it("includes the next value in a hidden field and forwards it to login", async () => {
    const user = userEvent.setup();
    render(<SignUpForm next="/auth/invite?token=abc" />);
    await goToDetailsStep(user, "person@example.com");

    expect(document.querySelector('input[name="next"]')).toHaveValue(
      "/auth/invite?token=abc",
    );
    expect(
      screen.getByRole("link", { name: "Log in" }),
    ).toHaveAttribute(
      "href",
      `/login?next=${encodeURIComponent("/auth/invite?token=abc")}`,
    );
  });

  it("passes next through to the Google sign-in button", async () => {
    const user = userEvent.setup();
    render(<SignUpForm next="/auth/invite?token=abc" />);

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
    signUpAction.mockResolvedValue({
      status: "error",
      fieldErrors: {
        firstName: ["First name is required."],
        lastName: ["Last name is required."],
        email: ["Enter a valid email address."],
        password: ["Password must be at least 8 characters."],
      },
    });

    const user = userEvent.setup();
    render(<SignUpForm />);

    await goToDetailsStep(user);
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("First name is required."),
    ).toBeInTheDocument();
    expect(screen.getByText("Last name is required.")).toBeInTheDocument();
    expect(
      screen.getByText("Enter a valid email address."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Password must be at least 8 characters."),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("First name")).toHaveAttribute(
      "aria-describedby",
      "firstName-error",
    );
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("shows the email-already-used error on the email field", async () => {
    signUpAction.mockResolvedValue({
      status: "error",
      fieldErrors: {
        email: ["An account with this email already exists. Log in instead."],
      },
    });

    const user = userEvent.setup();
    render(<SignUpForm />);

    await goToDetailsStep(user, "taken@example.com");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await screen.findByText(
      "An account with this email already exists. Log in instead.",
    );
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(
      "An account with this email already exists. Log in instead.",
    );
  });

  it("shows a form-level error from the returned state", async () => {
    signUpAction.mockResolvedValue({
      status: "error",
      message: "Too many attempts. Wait a minute, then try again.",
    });

    const user = userEvent.setup();
    render(<SignUpForm />);

    await goToDetailsStep(user);
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Wait a minute, then try again.",
    );
  });

  it("keeps the name and email values after a failed submission", async () => {
    signUpAction.mockResolvedValue({
      status: "error",
      message: "We couldn't create your account. Try again.",
    });

    const user = userEvent.setup();
    render(<SignUpForm />);

    await goToDetailsStep(user, "jane@example.com");
    await user.type(screen.getByLabelText("First name"), "Jane");
    await user.type(screen.getByLabelText("Last name"), "Doe");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await screen.findByText("We couldn't create your account. Try again.");

    expect(screen.getByLabelText("First name")).toHaveValue("Jane");
    expect(screen.getByLabelText("Last name")).toHaveValue("Doe");
    expect(screen.getByLabelText("Email")).toHaveValue("jane@example.com");
  });

  it("includes the next value in a hidden field and forwards it to login", async () => {
    const user = userEvent.setup();
    render(<SignUpForm next="/auth/invite?token=abc" />);

    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      `/login?next=${encodeURIComponent("/auth/invite?token=abc")}`,
    );

    await goToDetailsStep(user);

    expect(document.querySelector('input[name="next"]')).toHaveValue(
      "/auth/invite?token=abc",
    );
  });

  it("disables the submit button and changes its text while pending", async () => {
    let resolveAction: (value: { status: "idle" }) => void = () => {};
    signUpAction.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAction = resolve;
        }),
    );

    const user = userEvent.setup();
    render(<SignUpForm />);

    await goToDetailsStep(user);
    await user.click(screen.getByRole("button", { name: "Continue" }));

    const button = screen.getByRole("button", {
      name: "Creating account...",
    });
    expect(button).toBeDisabled();

    await act(async () => {
      resolveAction({ status: "idle" });
    });
  });
});
