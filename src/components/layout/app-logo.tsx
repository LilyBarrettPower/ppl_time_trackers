import { Timer } from "lucide-react";
import Link from "next/link";

export function AppLogo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold">
      <span className="inline-flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground">
        <Timer className="size-4" aria-hidden />
      </span>
      <span>Job Time Tracker</span>
    </Link>
  );
}
