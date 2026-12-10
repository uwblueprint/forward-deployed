import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type FormFieldProps = React.ComponentProps<typeof Input> & {
  label: string;
  name: string;
  error?: string;
  /** Figma "input" helper line under the field (text/secondary), e.g. "Enter your email address". */
  description?: React.ReactNode;
  /** Shows the design system's red asterisk. Visual only; validation stays server-side. */
  requiredMark?: boolean;
  /** Keeps the label for screen readers but hides it (placeholder-only designs). */
  hideLabel?: boolean;
  /**
   * Keeps the error for screen readers but hides the line under the field, for designs
   * whose invalid state only recolours the label and border (e.g. auth "Invalid Email").
   */
  hideErrorText?: boolean;
};

/**
 * Figma "input": label (14/24), field, helper line, 6px apart. The field is Large (40px)
 * unless `size` says otherwise. When disabled, the label and helper turn text/disabled
 * (the asterisk stays red). The error line under the field is ours; Figma's invalid
 * state only turns the label and border red.
 */
function FormField({
  label,
  name,
  error,
  description,
  requiredMark,
  hideLabel,
  hideErrorText,
  size = "lg",
  disabled,
  className,
  ...props
}: FormFieldProps) {
  const descriptionId = description ? `${name}-description` : undefined;
  const errorId = error ? `${name}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div data-slot="form-field" className="flex w-full flex-col gap-1.5">
      <div className={cn("flex items-start gap-0.5", hideLabel && "sr-only")}>
        <Label
          htmlFor={name}
          className={cn(
            "text-body-sm font-normal",
            error ? "text-danger" : "text-foreground",
            disabled && "text-disabled-foreground",
          )}
        >
          {label}
        </Label>
        {/* Outside the <label> so the accessible name stays just `label`. */}
        {requiredMark && (
          <span aria-hidden className="text-body-sm text-danger">
            *
          </span>
        )}
      </div>
      <Input
        {...props}
        id={name}
        name={name}
        size={size}
        disabled={disabled}
        aria-required={requiredMark ? true : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={className}
      />
      {description && (
        <p
          id={descriptionId}
          className={cn(
            "text-body-sm",
            disabled ? "text-disabled-foreground" : "text-muted-foreground",
          )}
        >
          {description}
        </p>
      )}
      {error && (
        <p id={errorId} className={cn("text-body-sm text-danger", hideErrorText && "sr-only")}>
          {error}
        </p>
      )}
    </div>
  );
}

export { FormField };
export type { FormFieldProps };
