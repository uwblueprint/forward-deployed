"use client";

import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type CodeInputProps = {
  /** How many boxes, one digit each. */
  length: number;
  /** Name of the hidden field the form submits the whole code under. */
  name: string;
  label: string;
  /** Called with the digits typed so far, in box order. */
  onChange: (code: string) => void;
  error?: string;
  requiredMark?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
};

/**
 * One-time code as separate boxes (Figma 585:3816, "squares"): 54x69, 6px
 * apart, border/default, radius 6, no fill. Typing moves to the next box,
 * Backspace on an empty box goes back, and a pasted or autofilled code is
 * spread across the boxes. The boxes form one group named by the label.
 */
export function CodeInput({
  length,
  name,
  label,
  onChange,
  error,
  requiredMark,
  autoFocus,
  disabled,
}: CodeInputProps) {
  const labelId = useId();
  const errorId = `${name}-error`;
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length }, () => ""),
  );
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  function update(next: string[]) {
    setDigits(next);
    onChange(next.join(""));
  }

  function focusBox(index: number) {
    const box = boxes.current[Math.max(0, Math.min(length - 1, index))];
    box?.focus();
    box?.select();
  }

  // Spreads a run of digits across the boxes from `start`; a whole code always starts at the first box.
  function fill(start: number, text: string) {
    const incoming = text.replace(/\D/g, "").slice(0, length);
    if (!incoming) return;
    const from = incoming.length === length ? 0 : start;
    const next = [...digits];
    for (let i = 0; i < incoming.length && from + i < length; i++) {
      next[from + i] = incoming[i];
    }
    update(next);
    focusBox(from + incoming.length);
  }

  function clear(index: number) {
    const next = [...digits];
    next[index] = "";
    update(next);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-0.5">
        <span
          id={labelId}
          className={cn(
            "text-body-sm",
            error ? "text-danger" : "text-foreground",
          )}
        >
          {label}
        </span>
        {requiredMark && (
          <span aria-hidden className="text-body-sm text-danger">
            *
          </span>
        )}
      </div>
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={error ? errorId : undefined}
        className="flex gap-1.5"
      >
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(element) => {
              boxes.current[index] = element;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${index + 1} of ${length}`}
            aria-required={requiredMark ? true : undefined}
            aria-invalid={error ? true : undefined}
            autoFocus={autoFocus && index === 0}
            disabled={disabled}
            value={digit}
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
              const raw = event.target.value;
              if (raw === "") {
                clear(index);
                return;
              }
              const typed = raw.replace(/\D/g, "");
              if (!typed) return;
              // When the caret was beside the old digit rather than over it, drop the old one.
              const fresh =
                digit && typed.length === 2
                  ? typed.startsWith(digit)
                    ? typed.slice(1)
                    : typed.slice(0, -1)
                  : typed;
              fill(index, fresh);
            }}
            onPaste={(event) => {
              event.preventDefault();
              fill(index, event.clipboardData.getData("text"));
            }}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digit && index > 0) {
                event.preventDefault();
                clear(index - 1);
                focusBox(index - 1);
              } else if (event.key === "ArrowLeft" && index > 0) {
                event.preventDefault();
                focusBox(index - 1);
              } else if (event.key === "ArrowRight" && index < length - 1) {
                event.preventDefault();
                focusBox(index + 1);
              }
            }}
            className="h-[69px] w-[54px] min-w-0 shrink rounded-sm border border-border-default bg-transparent text-center text-header-lg text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:border-disabled disabled:bg-disabled disabled:text-disabled-foreground aria-invalid:border-danger-border"
          />
        ))}
      </div>
      <input type="hidden" name={name} value={digits.join("")} />
      {error && (
        <p id={errorId} className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
