import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Split layout from Figma "✅ Authentication" > final design (e.g. 585:2955):
 * brand panel on the left, form column on the right. The brand panel is
 * desktop-only; the design has no mobile frames.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-1">
      <aside className="relative hidden shrink-0 overflow-hidden border-r border-border-default bg-primary lg:block lg:w-[46.5%] xl:w-[670px]">
        {/* Figma's panel frame starts at y=-18, so its y=300/434 are 282/416 here.
            The photo keeps its drawn size but stretches down on taller screens. */}
        <div className="absolute top-[282px] bottom-0 left-[-164px] min-h-[761px] w-[1014px]">
          <Image
            src="/auth/team-photo.jpg"
            alt=""
            fill
            sizes="1014px"
            priority
            className="object-cover object-top"
          />
        </div>
        <div className="absolute inset-x-0 top-[282px] h-[438px] bg-linear-to-b from-primary to-primary/0" />
        <div className="absolute inset-x-0 top-[416px] bottom-0 bg-primary opacity-40" />
        {/* Figma stretches the grain over the whole panel rather than cropping it. */}
        <div className="absolute inset-0 bg-[url(/auth/texture.jpg)] bg-size-[100%_100%] opacity-50 mix-blend-color-dodge" />
        <Image
          src="/auth/blueprint-logo.png"
          alt="blueprint"
          width={205}
          height={47}
          className="absolute top-[86px] left-[59px] h-[47px] w-[205px]"
        />
        <p className="absolute top-[159px] left-[59px] max-w-[317px] text-body-lg text-primary-foreground">
          Blueprint is a design team that builds bespoke tech for local and
          global nonprofits.
        </p>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col bg-canvas">{children}</main>
    </div>
  );
}

type BackTarget = { href: string } | { onClick: () => void };

type AuthScreenProps = {
  title: string;
  description?: ReactNode;
  /** Renders the "Back" button in the top bar. Omit for an empty bar. */
  back?: BackTarget;
  /** Create-account step 1 (561:9235) is drawn with no top bar at all. */
  topBar?: boolean;
  children?: ReactNode;
};

/** One auth screen inside AuthShell: top bar, then a centred 502px column. */
export function AuthScreen({
  title,
  description,
  back,
  topBar = true,
  children,
}: AuthScreenProps) {
  return (
    <>
      {topBar && (
        <div className="flex h-[41px] shrink-0 items-center border-b border-border-default bg-secondary">
          {back && <BackButton target={back} />}
        </div>
      )}
      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:p-14">
        <div className="flex w-full max-w-[502px] flex-col gap-8">
          <div className="flex flex-col gap-4">
            <h1 className="text-header-lg text-foreground">{title}</h1>
            {description && (
              <div className="text-body-lg text-muted-foreground">
                {description}
              </div>
            )}
          </div>
          {children}
        </div>
      </div>
    </>
  );
}

const backClassName =
  "h-10 gap-2 rounded-none px-4 text-brand hover:bg-transparent hover:text-brand hover:underline";

function BackButton({ target }: { target: BackTarget }) {
  if ("href" in target) {
    // A real link (not Button render=Link, which adds role="button").
    return (
      <Link
        href={target.href}
        className={cn(buttonVariants({ variant: "ghost" }), backClassName)}
      >
        <ArrowLeftIcon />
        Back
      </Link>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      className={backClassName}
      onClick={target.onClick}
    >
      <ArrowLeftIcon />
      Back
    </Button>
  );
}

/**
 * Divider with a centred "OR" between the Google button and the email form:
 * two lines of at most 200px (text/disabled), so "OR" sits in a 102px gap.
 */
export function AuthDivider() {
  return (
    <div className="flex items-center justify-between gap-4" role="separator">
      <span className="h-px max-w-50 min-w-0 flex-1 bg-disabled-foreground" />
      <span className="text-caption-sm text-disabled-foreground">OR</span>
      <span className="h-px max-w-50 min-w-0 flex-1 bg-disabled-foreground" />
    </div>
  );
}

/** The links row under the primary button, e.g. "Don’t have an account? Register". */
export function AuthLinks({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-body-sm">
      {children}
    </div>
  );
}

export const authLinkClassName = "font-medium text-brand hover:underline";

/** Sign-in and sign-up's links row: switch to the other one, or reset the password. */
export function AuthFormLinks({
  prompt,
  label,
  href,
}: {
  prompt: string;
  label: string;
  href: string;
}) {
  return (
    <AuthLinks>
      <p className="text-muted-foreground">
        {prompt}{" "}
        <Link href={href} className={authLinkClassName}>
          {label}
        </Link>
      </p>
      <Link href="/forgot-password" className={authLinkClassName}>
        Forgot Password
      </Link>
    </AuthLinks>
  );
}

/** The full-width "Continue" submit button; reads `pendingLabel` while the form submits. */
export function ContinueButton({
  pending = false,
  pendingLabel,
  disabled = pending,
}: {
  pending?: boolean;
  pendingLabel?: string;
  disabled?: boolean;
}) {
  return (
    <Button type="submit" size="lg" disabled={disabled} className="w-full">
      {pending ? pendingLabel : "Continue"}
      {!pending && <ArrowRightIcon />}
    </Button>
  );
}

/**
 * Figma's invalid auth field (585:3589): a 1px border/danger edge with no glow,
 * in place of the design system's 2px red border.
 */
export const authInvalidFieldClassName =
  "aria-invalid:border-danger-border aria-invalid:ring-0";
