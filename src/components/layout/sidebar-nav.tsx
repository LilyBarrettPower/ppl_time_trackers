"use client";
// Client Component: it needs usePathname() to highlight the current page,
// and the current URL is only known in the browser.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { isActive, NAV_ITEMS } from "./nav-items";

/** Reads the current URL and highlights the matching link. */
export function SidebarNav() {
  return <SidebarNavView pathname={usePathname()} />;
}

/**
 * The links themselves. With pathname = null nothing is highlighted:
 * that version is the <Suspense> fallback on pages whose URL isn't known
 * at build time (e.g. /clients/[clientId]).
 */
export function SidebarNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname !== null && isActive(href, pathname);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-accent-subtle text-accent"
                : "text-muted hover:bg-subtle hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
