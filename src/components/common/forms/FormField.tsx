import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type FormFieldProps = React.ComponentProps<typeof Input> & {
  label: string;
  name: string;
  error?: string;
  /** Shows the design system's red asterisk. Visual only; validation stays server-side. */
  requiredMark?: boolean;
  /** Keeps the label for screen readers but hides it (placeholder-only designs). */
  hideLabel?: boolean;
};

function FormField({
  label,
  name,
  error,
  requiredMark,
  hideLabel,
  className,
  ...props
}: FormFieldProps) {
  return (
    <div data-slot="form-field" className="flex w-full flex-col gap-1.5">
      <div className={cn("flex items-start gap-0.5", hideLabel && "sr-only")}>
        <Label
          htmlFor={name}
          className={cn(
            "text-body-sm font-normal",
            error ? "text-danger" : "text-foreground",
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
        aria-required={requiredMark ? true : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={cn(
          "h-10 py-2 text-body-md",
          className,
        )}
      />
      {error && (
        <p id={`${name}-error`} className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export { FormField };
