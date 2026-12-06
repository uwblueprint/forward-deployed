import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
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
      <aside className="relative hidden shrink-0 overflow-hidden border-r border-border bg-primary lg:block lg:w-[46.5%] xl:w-[670px]">
        <Image
          src="/auth/team-photo.jpg"
          alt=""
          width={1014}
          height={761}
          priority
          className="absolute top-[300px] left-[-164px] h-[761px] w-[1014px] max-w-none object-cover"
        />
        <div className="absolute inset-x-0 top-[300px] h-[438px] bg-linear-to-b from-primary to-primary/0" />
        <div className="absolute inset-x-0 top-[434px] bottom-0 bg-primary opacity-40" />
        <div className="absolute inset-0 bg-[url(/auth/texture.jpg)] bg-cover opacity-50 mix-blend-color-dodge" />
        {/* Figma's panel frame starts at y=-18, so its y=104/177 are 86/159 here. */}
        <Image
          src="/auth/blueprint-logo.png"
          alt="blueprint"
          width={205}
          height={47}
          className="absolute top-[86px] left-[59px] h-[47px] w-[205px]"
        />
        <p className="absolute top-[159px] left-[59px] max-w-[318px] text-body-lg text-primary-foreground">
          Blueprint is a design team that builds bespoke tech for local and
          global nonprofits.
        </p>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col bg-muted">{children}</main>
    </div>
  );
}

type BackTarget = { href: string } | { onClick: () => void };

type AuthScreenProps = {
  title: string;
  description?: ReactNode;
  /** Renders the "Back" button in the top bar. Omit for an empty bar. */
  back?: BackTarget;
  children?: ReactNode;
};

/** One auth screen inside AuthShell: top bar, then a centred 502px column. */
export function AuthScreen({
  title,
  description,
  back,
  children,
}: AuthScreenProps) {
  return (
    <>
      <div className="flex h-[41px] shrink-0 items-center border-b border-border bg-secondary">
        {back && <BackButton target={back} />}
      </div>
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

/** Divider with a centred "OR" between the Google button and the email form. */
export function AuthDivider() {
  return (
    <div className="flex items-center gap-4" role="separator">
      <span className="h-px flex-1 bg-border" />
      <span className="text-caption-sm text-muted-foreground">OR</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** The links row under the primary button, e.g. "Don't have an account? Register". */
export function AuthLinks({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-body-sm">
      {children}
    </div>
  );
}

export const authLinkClassName = "font-medium text-brand hover:underline";
