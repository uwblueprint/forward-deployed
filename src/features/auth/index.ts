/**
 * Public API Barrel for auth feature module.
 * EXPORT ONLY: Components, hooks, schemas, and types intended for external consumption.
 * DO NOT export internal sub-components or route-specific logic.
 */

export {
  requestPasswordReset,
  resendVerificationEmail,
  signInWithEmail,
  signOut,
  signOutAction,
  signUpWithEmail,
  updatePassword,
  verifyResetCode,
} from "./api";
export type { AuthError, AuthResult, AuthSessionData } from "./api";
export type { Role, RoleResolver } from "./api";
export {
  getPendingEmail,
  getUserRole,
  isProtectedPath,
  requireRole,
  requireRoleForRoute,
  resolveRoleRedirect,
} from "./api";
export {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyResetCodeSchema,
} from "./schemas";
export type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendVerificationInput,
  ResetPasswordInput,
  VerifyResetCodeInput,
} from "./schemas";
export {
  AuthScreen,
  AuthShell,
  CheckEmailPanel,
  ForgotPasswordFlow,
  SignInForm,
  SignUpForm,
} from "./components";
