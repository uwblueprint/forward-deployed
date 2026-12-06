import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const resendVerificationEmailAction = vi.fn();

vi.mock("../api/actions", () => ({
  resendVerificationEmailAction: (...args: unknown[]) =>
    resendVerificationEmailAction(...args),
}));

import { CheckEmailPanel } from "./CheckEmailPanel";

beforeEach(() => {
  resendVerificationEmailAction.mockReset();
});

describe("CheckEmailPanel", () => {
  it("shows the check-your-email message with the address", () => {
    render(<CheckEmailPanel email="new@example.com" />);

    expect(
      screen.getByRole("heading", { name: "Check your email" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/We sent a confirmation link to/),
    ).toHaveTextContent(
      "We sent a confirmation link to new@example.com. Open it to finish creating your account.",
    );
  });

  it("starts the resend button on cooldown, since an email was just sent", () => {
    render(<CheckEmailPanel email="new@example.com" />);

    expect(
      screen.getByRole("button", {
        name: /^Resend confirmation email in \d+s$/,
      }),
    ).toBeDisabled();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
  });

  it("asks for the address and resends to it when none is known", async () => {
    resendVerificationEmailAction.mockResolvedValue({
      status: "success",
      message:
        "If an account exists and needs verification, we've sent a new confirmation email.",
    });

    const user = userEvent.setup();
    render(<CheckEmailPanel email={null} />);

    await user.type(screen.getByLabelText("Email"), "typed@example.com");
    await user.click(
      screen.getByRole("button", { name: "Resend confirmation email" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "we've sent a new confirmation email.",
    );
    const formData = resendVerificationEmailAction.mock.calls[0][1] as FormData;
    expect(formData.get("email")).toBe("typed@example.com");
  });

  it("treats an empty saved address as unknown and resends to the typed one", async () => {
    resendVerificationEmailAction.mockResolvedValue({
      status: "success",
      message: "Sent.",
    });

    const user = userEvent.setup();
    render(<CheckEmailPanel email="" />);

    await user.type(screen.getByLabelText("Email"), "typed@example.com");
    await user.click(
      screen.getByRole("button", { name: "Resend confirmation email" }),
    );

    await screen.findByRole("status");
    const formData = resendVerificationEmailAction.mock.calls[0][1] as FormData;
    expect(formData.get("email")).toBe("typed@example.com");
  });

  it("clears resend feedback when the typed address changes", async () => {
    resendVerificationEmailAction.mockResolvedValue({
      status: "success",
      message: "Sent.",
    });

    const user = userEvent.setup();
    render(<CheckEmailPanel email={null} />);

    await user.type(screen.getByLabelText("Email"), "first@example.com");
    await user.click(
      screen.getByRole("button", { name: "Resend confirmation email" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Sent.");

    await user.clear(screen.getByLabelText("Email"));
    await user.type(screen.getByLabelText("Email"), "second@example.com");

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Resend confirmation email" }),
    ).toBeEnabled();
  });

  it("keeps next on the resend and on the links", async () => {
    resendVerificationEmailAction.mockResolvedValue({
      status: "success",
      message: "Sent.",
    });

    const user = userEvent.setup();
    render(<CheckEmailPanel email={null} next="/auth/invite?token=abc" />);

    await user.type(screen.getByLabelText("Email"), "typed@example.com");
    await user.click(
      screen.getByRole("button", { name: "Resend confirmation email" }),
    );
    await screen.findByRole("status");

    const formData = resendVerificationEmailAction.mock.calls[0][1] as FormData;
    expect(formData.get("next")).toBe("/auth/invite?token=abc");
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login?next=%2Fauth%2Finvite%3Ftoken%3Dabc",
    );
    expect(screen.getByRole("link", { name: "Sign up again" })).toHaveAttribute(
      "href",
      "/register?next=%2Fauth%2Finvite%3Ftoken%3Dabc",
    );
  });

  it("links back to login and register", () => {
    render(<CheckEmailPanel email="new@example.com" />);

    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.getByRole("link", { name: "Sign up again" })).toHaveAttribute(
      "href",
      "/register",
    );
  });

  it("tells someone who already has an account what to do, without saying whether they do", () => {
    render(<CheckEmailPanel email="zara@example.com" />);
    expect(screen.getByText(/Already have an account with this address\? No new email is sent\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "reset your password" })).toHaveAttribute("href", "/forgot-password");
  });
});
