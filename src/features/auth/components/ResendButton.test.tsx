import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResendButton } from "./ResendButton";

const action = vi.fn();

beforeEach(() => {
  action.mockReset();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

async function tick(seconds: number) {
  for (let i = 0; i < seconds; i += 1) {
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
  }
}

describe("ResendButton", () => {
  it("counts down from the cooldown, then enables", async () => {
    render(
      <ResendButton
        action={action}
        email="a@example.com"
        cooldownSeconds={3}
      />,
    );

    expect(screen.getByRole("button", { name: "Resend in 3s" })).toBeDisabled();

    await tick(1);
    expect(screen.getByRole("button", { name: "Resend in 2s" })).toBeDisabled();

    await tick(2);
    expect(screen.getByRole("button", { name: "Resend" })).not.toBeDisabled();
  });

  it("sends the email, shows success and restarts the cooldown", async () => {
    action.mockResolvedValue({
      status: "success",
      message: "We've sent a new confirmation email.",
    });

    const user = setup();
    render(
      <ResendButton
        action={action}
        email="a@example.com"
        startWithCooldown={false}
        cooldownSeconds={30}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Resend" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "We've sent a new confirmation email.",
    );
    const formData = action.mock.calls[0][1] as FormData;
    expect(formData.get("email")).toBe("a@example.com");
    expect(
      screen.getByRole("button", { name: "Resend in 30s" }),
    ).toBeDisabled();
  });

  it("sends next with the email when given", async () => {
    action.mockResolvedValue({ status: "success", message: "Sent." });

    const user = setup();
    render(
      <ResendButton
        action={action}
        email="a@example.com"
        next="/auth/invite?token=abc"
        startWithCooldown={false}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Resend" }));

    await screen.findByRole("status");
    const formData = action.mock.calls[0][1] as FormData;
    expect(formData.get("next")).toBe("/auth/invite?token=abc");
  });

  it("shows the error and stays available after a failed resend", async () => {
    action.mockResolvedValue({
      status: "error",
      message: "Too many attempts. Wait a minute, then try again.",
    });

    const user = setup();
    render(
      <ResendButton
        action={action}
        email="a@example.com"
        startWithCooldown={false}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Resend" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Wait a minute, then try again.",
    );
    expect(screen.getByRole("button", { name: "Resend" })).not.toBeDisabled();
  });

  it("shows a friendly error when the request itself fails", async () => {
    action.mockRejectedValue(new TypeError("Failed to fetch"));

    const user = setup();
    render(
      <ResendButton
        action={action}
        email="a@example.com"
        startWithCooldown={false}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Resend" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't send the email.",
    );
    expect(screen.getByRole("button", { name: "Resend" })).not.toBeDisabled();
  });

  it("shows an email field error from the action", async () => {
    action.mockResolvedValue({
      status: "error",
      fieldErrors: { email: ["Enter a valid email address."] },
    });

    const user = setup();
    render(<ResendButton action={action} email="" startWithCooldown={false} />);

    await user.click(screen.getByRole("button", { name: "Resend" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a valid email address.",
    );
  });
});
