/**
 * Public API Barrel for auth feature module.
 * EXPORT ONLY: Components, hooks, schemas, and types intended for external consumption.
 * DO NOT export internal sub-components or route-specific logic.
 */

export { signOutAction } from "./api/actions";
export { getPendingEmail } from "./api/pendingEmail";
export { getUserRole, requireRole, requireRoleForRoute } from "./api/requireRole";
export { resolveRoleRedirect } from "./api/resolveRoleRedirect";
export { isProtectedPath } from "./api/session";
export { AuthScreen, AuthShell } from "./components/AuthShell";
export { CheckEmailPanel } from "./components/CheckEmailPanel";
export { ForgotPasswordFlow } from "./components/ForgotPasswordFlow";
export { SignInForm } from "./components/SignInForm";
export { SignUpForm } from "./components/SignUpForm";
