import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * Simple data table pieces. Numbers are right-aligned with tabular digits
 * so columns of amounts line up. On narrow screens the table scrolls
 * sideways inside its card instead of squashing or breaking the page.
 */
export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto">
      <table
        className={cn("w-full min-w-[36rem] text-sm", className)}
        {...props}
      />
    </div>
  );
}

export function Th({
  numeric,
  className,
  ...props
}: ComponentProps<"th"> & { numeric?: boolean }) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b border-border px-4 py-2.5 text-xs font-medium whitespace-nowrap text-muted first:pl-5 last:pr-5",
        numeric ? "text-right" : "text-left",
        className,
      )}
      {...props}
    />
  );
}

export function Td({
  numeric,
  className,
  ...props
}: ComponentProps<"td"> & { numeric?: boolean }) {
  return (
    <td
      className={cn(
        "border-b border-border px-4 py-2.5 first:pl-5 last:pr-5",
        numeric && "text-right whitespace-nowrap tabular-nums",
        className,
      )}
      {...props}
    />
  );
}
