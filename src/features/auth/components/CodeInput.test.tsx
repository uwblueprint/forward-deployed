import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CodeInput } from "./CodeInput";

function boxes() {
  return screen.getAllByRole("textbox") as HTMLInputElement[];
}

function values() {
  return boxes().map((box) => box.value);
}

describe("CodeInput", () => {
  it("names the boxes as one group, digit by digit", () => {
    render(<CodeInput length={6} name="code" label="Code" onChange={() => {}} />);

    expect(screen.getByRole("group", { name: "Code" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Digit 1 of 6" })).toHaveAttribute(
      "autocomplete",
      "one-time-code",
    );
    expect(boxes()).toHaveLength(6);
  });

  it("reports the digits typed so far and submits them under one name", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <CodeInput length={6} name="code" label="Code" onChange={onChange} />,
    );

    await user.type(boxes()[0], "4x2");

    expect(onChange).toHaveBeenLastCalledWith("42");
    expect(container.querySelector('input[type="hidden"][name="code"]')).toHaveValue("42");
    expect(boxes()[2]).toHaveFocus();
  });

  it("replaces a box's digit when typed over, and moves with the arrow keys", async () => {
    const user = userEvent.setup();
    render(<CodeInput length={4} name="code" label="Code" onChange={() => {}} />);

    await user.type(boxes()[0], "123");
    await user.click(boxes()[1]);
    await user.keyboard("9");

    expect(values()).toEqual(["1", "9", "3", ""]);
    expect(boxes()[2]).toHaveFocus();

    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(boxes()[0]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(boxes()[1]).toHaveFocus();
  });

  it("fills from the first box when a whole code is pasted anywhere", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<CodeInput length={6} name="code" label="Code" onChange={onChange} />);

    await user.click(boxes()[4]);
    await user.paste("Your code: 987654");

    expect(values()).toEqual(["9", "8", "7", "6", "5", "4"]);
    expect(onChange).toHaveBeenLastCalledWith("987654");
  });

  it("marks every box invalid and describes the group with the error", () => {
    render(
      <CodeInput
        length={6}
        name="code"
        label="Code"
        onChange={() => {}}
        error="That code is incorrect or has expired."
      />,
    );

    expect(screen.getByRole("group", { name: "Code" })).toHaveAccessibleDescription(
      "That code is incorrect or has expired.",
    );
    expect(boxes().every((box) => box.getAttribute("aria-invalid") === "true")).toBe(true);
  });
});
