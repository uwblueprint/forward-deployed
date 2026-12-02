import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requestPasswordResetAction = vi.fn();
const verifyResetCodeAction = vi.fn();
const updatePasswordAction = vi.fn();

vi.mock("../api/actions", () => ({
  requestPasswordResetAction: (...args: unknown[]) =>
    requestPasswordResetAction(...args),
  verifyResetCodeAction: (...args: unknown[]) =>
    verifyResetCodeAction(...args),
  updatePasswordAction: (...args: unknown[]) =>
    updatePasswordAction(...args),
}));

import { ForgotPasswordFlow } from "./ForgotPasswordFlow";

const SENT = {
  status: "success",
  message: "If an account exists for that email, we've sent a code.",
};

beforeEach(() => {
  requestPasswordResetAction.mockReset();
  verifyResetCodeAction.mockReset();
  updatePasswordAction.mockReset();
});

async function goToCodeStep(user: ReturnType<typeof userEvent.setup>) {
  requestPasswordResetAction.mockResolvedValue(SENT);
  await user.type(screen.getByLabelText("Email"), "person@example.com");
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText("Code sent to person@example.com");
}

describe("ForgotPasswordFlow", () => {
  it("starts on the email step with a back link to login", () => {
    render(<ForgotPasswordFlow />);

    expect(
      screen.getByRole("heading", { name: "Reset Password" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Enter your email to reset your password."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("advances from the email step to the code step on success", async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);

    expect(requestPasswordResetAction).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Code")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Resend in \d+s$/ }),
    ).toBeDisabled();
  });

  it("shows a field error on the email step without advancing", async () => {
    requestPasswordResetAction.mockResolvedValue({
      status: "error",
      fieldErrors: { email: ["Enter a valid email address."] },
    });

    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("Enter a valid email address."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
  });

  it("keeps Continue disabled until a code is typed, digits only", async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);

    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();

    await user.type(screen.getByLabelText("Code"), "12ab34");

    expect(screen.getByLabelText("Code")).toHaveValue("1234");
    expect(
      screen.getByRole("button", { name: "Continue" }),
    ).not.toBeDisabled();
  });

  it("shows a code error without advancing", async () => {
    verifyResetCodeAction.mockResolvedValue({
      status: "error",
      fieldErrors: { code: ["That code is incorrect or has expired."] },
    });

    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);
    await user.type(screen.getByLabelText("Code"), "000000");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("That code is incorrect or has expired."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Enter your new password."),
    ).not.toBeInTheDocument();
  });

  it("advances to the password step once the code is verified", async () => {
    verifyResetCodeAction.mockResolvedValue({ status: "success" });

    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);
    await user.type(screen.getByLabelText("Code"), "123456");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("Enter your new password."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Verify Password")).toBeInTheDocument();
  });

  it("returns to the email step when Back is clicked on the code step", async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);
    await user.click(screen.getByRole("button", { name: "Back" }));

    expect(
      screen.getByText("Enter your email to reset your password."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("");
  });

  it("disables the submit button while the action is pending", async () => {
    let resolveAction: (value: { status: "idle" }) => void = () => {};
    requestPasswordResetAction.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAction = resolve;
        }),
    );

    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await user.type(screen.getByLabelText("Email"), "person@example.com");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      screen.getByRole("button", { name: "Sending code..." }),
    ).toBeDisabled();

    await act(async () => {
      resolveAction({ status: "idle" });
    });
  });
});
