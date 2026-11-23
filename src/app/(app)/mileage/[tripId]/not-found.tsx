import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function TripNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="Trip not found"
      description="It may have been removed, or the link is wrong."
      action={<ButtonLink href="/mileage">Back to mileage</ButtonLink>}
    />
  );
}
