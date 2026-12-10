import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FormField } from "./FormField";

describe("FormField", () => {
  it("renders the label", () => {
    render(<FormField label="Email" name="email" type="email" />);

    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("does not set aria-invalid or aria-describedby when there's no error", () => {
    render(<FormField label="Email" name="email" type="email" />);

    const input = screen.getByLabelText("Email");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("sets aria-invalid and aria-describedby when there's an error", () => {
    render(
      <FormField
        label="Email"
        name="email"
        type="email"
        error="Enter a valid email address."
      />,
    );

    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "email-error");
    expect(input).toHaveAccessibleDescription("Enter a valid email address.");
  });

  it("describes the field with its helper text, then any error", () => {
    const { rerender } = render(
      <FormField label="Email" name="email" type="email" description="Enter your email address" />,
    );

    const input = screen.getByLabelText("Email");
    expect(screen.getByText("Enter your email address")).toBeInTheDocument();
    expect(input).toHaveAccessibleDescription("Enter your email address");

    rerender(
      <FormField
        label="Email"
        name="email"
        type="email"
        description="Enter your email address"
        error="Enter a valid email address."
      />,
    );
    expect(input).toHaveAccessibleDescription("Enter your email address Enter a valid email address.");
  });

  it("passes disabled to the field", () => {
    render(<FormField label="Email" name="email" type="email" disabled description="Locked" />);

    expect(screen.getByLabelText("Email")).toBeDisabled();
  });

  it("can keep the error for screen readers only", () => {
    render(
      <FormField label="Email" name="email" type="email" error="Enter a valid email address." hideErrorText />,
    );

    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter a valid email address.");
    expect(screen.getByText("Enter a valid email address.")).toHaveClass("sr-only");
  });

  it("keeps the input's native size attribute out of the field size option", () => {
    render(<FormField label="Code" name="code" size="sm" />);

    expect(screen.getByLabelText("Code")).not.toHaveAttribute("size");
  });
});
