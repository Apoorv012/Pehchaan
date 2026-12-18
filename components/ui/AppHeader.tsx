import Link from "next/link";
import type { ReactNode } from "react";

/** The Pehchaan mark: a violet tile with प (the first letter of पहचान). */
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight">
      <span aria-hidden className="grid size-7 place-items-center rounded-lg bg-[image:var(--app-gradient)] text-sm font-bold text-white">
        प
      </span>
      Pehchaan
    </Link>
  );
}

/** One header for every app screen: logo on the left, actions (or a title) on the right. */
export function AppHeader({ children, wide = true }: { children?: ReactNode; wide?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-app-bg/85 backdrop-blur-md">
      <div className={`page ${wide ? "page-wide" : ""} flex h-14 items-center gap-2`}>
        <Logo />
        <div className="ml-auto flex items-center gap-2">{children}</div>
      </div>
    </header>
  );
}
