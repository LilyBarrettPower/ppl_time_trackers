"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { isActive, NAV_ITEMS } from "./nav-items";

/**
 * Bottom tab bar for phones and tablets: within thumb reach, like native
 * apps. Hidden on large screens, where the sidebar takes over.
 */
export function MobileNav() {
  return <MobileNavView pathname={usePathname()} />;
}

/** pathname = null renders without a highlight (the Suspense fallback). */
export function MobileNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur lg:hidden",
        // Keep clear of the iPhone home indicator.
        "pb-[env(safe-area-inset-bottom)]",
      )}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {NAV_ITEMS.filter((item) => item.mobile).map(
          ({ href, label, icon: Icon }) => {
            const active = pathname !== null && isActive(href, pathname);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-1 py-2 text-[11px] font-medium",
                    active ? "text-accent" : "text-muted",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                  {label}
                </Link>
              </li>
            );
          },
        )}
      </ul>
    </nav>
  );
}
