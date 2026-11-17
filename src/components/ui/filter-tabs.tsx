import Link from "next/link";
import { cn } from "@/lib/cn";

export interface FilterTab {
  href: string;
  label: string;
  active: boolean;
}

/**
 * A row of filter links, e.g. Active / Archived. They're plain links that
 * change the URL, so the chosen filter survives a refresh and can be
 * bookmarked or shared.
 */
export function FilterTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: FilterTab[];
}) {
  return (
    <nav aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto px-1">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap",
            tab.active
              ? "bg-surface text-foreground shadow-sm ring-1 ring-border"
              : "text-muted hover:text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
