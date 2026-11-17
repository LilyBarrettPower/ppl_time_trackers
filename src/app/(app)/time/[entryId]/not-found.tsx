import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function TimeEntryNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="Time entry not found"
      description="It may have been removed, or the link is wrong."
      action={<ButtonLink href="/time">Back to time</ButtonLink>}
    />
  );
}
