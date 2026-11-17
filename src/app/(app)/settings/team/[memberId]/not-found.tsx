import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** Shown when notFound() is called for a member ID that doesn't exist. */
export default function MemberNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="Member not found"
      description="They may not be part of this business, or the link is wrong."
      action={<ButtonLink href="/settings/team">Back to team</ButtonLink>}
    />
  );
}
