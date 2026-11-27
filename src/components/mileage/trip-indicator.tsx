import { Car } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { repo } from "@/lib/data";
import { formatKm } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import { cn } from "@/lib/cn";

/**
 * A reminder on every page that you've started a trip, so you remember to
 * enter the end reading when you arrive:
 *  - "sidebar": a card in the desktop sidebar
 *  - "bar":     a strip under the mobile top bar
 * Renders nothing when no trip is in progress.
 */
async function TripIndicatorInner({ variant }: { variant: "sidebar" | "bar" }) {
  const member = await getCurrentMember();
  const trip = await repo.mileage.getOpenTrip(member.organisationId, member.id);
  if (!trip) return null;

  return (
    <Link
      href="/mileage"
      className={cn(
        "flex items-center gap-3 bg-accent-subtle hover:bg-accent-subtle/70",
        variant === "sidebar"
          ? "mb-3 rounded-lg border border-accent/40 p-3"
          : "border-b border-accent/30 px-4 py-2 lg:hidden",
      )}
    >
      <Car className="size-4 shrink-0 text-accent" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">Trip in progress</span>
        <span className="block truncate text-xs text-muted">
          From {formatKm(trip.startOdometer)}
        </span>
      </span>
      <span className="shrink-0 text-sm font-medium text-accent">Finish</span>
    </Link>
  );
}

export function TripIndicator({ variant }: { variant: "sidebar" | "bar" }) {
  // Reads the "Viewing as" cookie, so it streams in; nothing shows meanwhile.
  return (
    <Suspense fallback={null}>
      <TripIndicatorInner variant={variant} />
    </Suspense>
  );
}
