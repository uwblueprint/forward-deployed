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

function codeBoxes() {
  return screen.getAllByRole("textbox", { name: /^Digit \d of 6$/ });
}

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
    expect(screen.getByRole("group", { name: "Code" })).toBeInTheDocument();
    expect(codeBoxes()).toHaveLength(6);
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

    // Figma 585:3589: the label itself reads "Invalid Email"; the message is for screen readers.
    const field = await screen.findByLabelText("Invalid Email");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription("Enter a valid email address.");
    expect(screen.getByText("Enter a valid email address.")).toHaveClass(
      "sr-only",
    );
    expect(
      screen.queryByRole("group", { name: "Code" }),
    ).not.toBeInTheDocument();
  });

  it("keeps Continue disabled until all six digits are typed, digits only", async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);

    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();

    await user.type(codeBoxes()[0], "12ab34");

    expect(codeBoxes().map((box) => (box as HTMLInputElement).value)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "",
      "",
    ]);
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();

    await user.keyboard("56");

    expect(
      screen.getByRole("button", { name: "Continue" }),
    ).not.toBeDisabled();
  });

  it("spreads a pasted code across the boxes and submits it as one value", async () => {
    verifyResetCodeAction.mockResolvedValue({ status: "success" });

    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);
    await user.click(codeBoxes()[2]);
    await user.paste("123 456");

    expect(codeBoxes().map((box) => (box as HTMLInputElement).value)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
    ]);

    await user.click(screen.getByRole("button", { name: "Continue" }));

    const formData = verifyResetCodeAction.mock.calls[0][1] as FormData;
    expect(formData.get("code")).toBe("123456");
    expect(formData.get("email")).toBe("person@example.com");
  });

  it("moves back a box on Backspace from an empty box", async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);
    await user.type(codeBoxes()[0], "12");
    await user.keyboard("{Backspace}");

    expect(codeBoxes()[1]).toHaveFocus();
    expect((codeBoxes()[1] as HTMLInputElement).value).toBe("");
    expect((codeBoxes()[0] as HTMLInputElement).value).toBe("1");
  });

  it("shows a code error without advancing", async () => {
    verifyResetCodeAction.mockResolvedValue({
      status: "error",
      fieldErrors: { code: ["That code is incorrect or has expired."] },
    });

    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);
    await user.type(codeBoxes()[0], "000000");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("That code is incorrect or has expired."),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Code" })).toHaveAccessibleDescription(
      "That code is incorrect or has expired.",
    );
    expect(
      screen.queryByText("Enter your new password."),
    ).not.toBeInTheDocument();
  });

  it("advances to the password step once the code is verified", async () => {
    verifyResetCodeAction.mockResolvedValue({ status: "success" });

    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);
    await user.type(codeBoxes()[0], "123456");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("Enter your new password."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Verify Password")).toBeInTheDocument();
    // Figma 585:3892: an empty top bar and a "Continue" button.
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("offers a way to start over when the reset session has expired", async () => {
    verifyResetCodeAction.mockResolvedValue({ status: "success" });
    updatePasswordAction.mockResolvedValue({
      status: "error",
      message: "Your reset session has expired. Start over.",
    });

    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);
    await user.type(codeBoxes()[0], "123456");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByText("Enter your new password.");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await screen.findByText("Your reset session has expired. Start over.");
    await user.click(screen.getByRole("button", { name: "Start over" }));

    expect(
      screen.getByText("Enter your email to reset your password."),
    ).toBeInTheDocument();
  });

  it("returns to the email step when Back is clicked on the code step", async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordFlow />);

    await goToCodeStep(user);
    await user.click(screen.getByRole("button", { name: "Back" }));

    expect(
      screen.getByText("Enter your email to reset your password."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Code" }),
    ).not.toBeInTheDocument();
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
