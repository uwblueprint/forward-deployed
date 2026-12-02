import { AuthShell } from "@/features/auth";

export default function AuthErrorLayout({ children }: LayoutProps<"/auth/error">) {
  return <AuthShell>{children}</AuthShell>;
}
