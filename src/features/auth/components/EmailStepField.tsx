import type { ComponentProps } from "react";
import { FormField } from "@/components/common/forms";
import { cn } from "@/lib/utils";
import { authInvalidFieldClassName } from "./AuthShell";

type EmailStepFieldProps = Omit<
  ComponentProps<typeof FormField>,
  "label" | "name" | "type" | "hideLabel" | "requiredMark" | "hideErrorText"
>;

/**
 * The placeholder-only email field on the email-first steps (585:2955, 561:9235,
 * 585:1468). Invalid (585:3589): a red "Invalid Email *" label appears over a
 * border/danger edge, with no message line; the message stays available to
 * screen readers through the field's description.
 */
export function EmailStepField({
  error,
  className,
  ...props
}: EmailStepFieldProps) {
  return (
    <FormField
      {...props}
      label={error ? "Invalid Email" : "Email"}
      name="email"
      type="email"
      hideLabel={!error}
      requiredMark={Boolean(error)}
      hideErrorText
      error={error}
      className={cn(authInvalidFieldClassName, className)}
    />
  );
}
