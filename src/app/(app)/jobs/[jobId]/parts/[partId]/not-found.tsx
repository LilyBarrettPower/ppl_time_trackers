import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function PartNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="Part not found"
      description="It may have been deleted, or the link is wrong."
      action={<ButtonLink href="/jobs">Back to jobs</ButtonLink>}
    />
  );
}
