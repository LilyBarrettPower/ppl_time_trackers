import { Car, Receipt, Settings } from "lucide-react";
import Link from "next/link";
import { AppLogo } from "./app-logo";
import { MemberSwitcher } from "./member-switcher";

/**
 * Top bar on phones and tablets. Mileage, Receipts and Settings live here because
 * the bottom bar only has room for five sections.
 */
export function MobileHeader() {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur lg:hidden">
      <AppLogo />
      <div className="flex items-center gap-1">
        <Link
          href="/mileage"
          aria-label="Mileage"
          className="rounded-lg p-2 text-muted hover:bg-subtle hover:text-foreground"
        >
          <Car className="size-5" aria-hidden />
        </Link>
        <Link
          href="/receipts"
          aria-label="Receipts"
          className="rounded-lg p-2 text-muted hover:bg-subtle hover:text-foreground"
        >
          <Receipt className="size-5" aria-hidden />
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          className="rounded-lg p-2 text-muted hover:bg-subtle hover:text-foreground"
        >
          <Settings className="size-5" aria-hidden />
        </Link>
        <MemberSwitcher compact />
      </div>
    </header>
  );
}
