import { z } from "zod";

export const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

// Upper limits the server enforces anyway. Checked here so the form can say
// which field is too long; without them the only feedback is "try again".
// Names: the database caps them at 100. Email: the longest valid address is
// 254 characters. Password: Supabase Auth rejects anything over 72.
const NAME_MAX = 100;
const EMAIL_MAX = 254;
const PASSWORD_MAX = 72;

const newPassword = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(PASSWORD_MAX, `Password must be ${PASSWORD_MAX} characters or fewer.`);

export const registerSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, "First name is required.")
    .max(NAME_MAX, `First name must be ${NAME_MAX} characters or fewer.`),
  lastName: z
    .string()
    .trim()
    .min(1, "Last name is required.")
    .max(NAME_MAX, `Last name must be ${NAME_MAX} characters or fewer.`),
  email: z.email("Enter a valid email address.").max(EMAIL_MAX, "That email address is too long."),
  password: newPassword,
});

export const forgotPasswordSchema = z.object({
  email: z.email("Enter a valid email address."),
});

export const resendVerificationSchema = z.object({
  email: z.email("Enter a valid email address."),
});

export const verifyResetCodeSchema = z.object({
  email: z.email("Enter a valid email address."),
  code: z
    .string()
    .trim()
    .min(1, "Enter the code sent to your email.")
    .regex(/^\d+$/, "The code must contain only digits."),
});

export const resetPasswordSchema = z
  .object({
    password: newPassword,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;
export type VerifyResetCodeInput = z.infer<typeof verifyResetCodeSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
