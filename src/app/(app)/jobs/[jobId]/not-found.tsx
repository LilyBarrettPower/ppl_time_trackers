import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function JobNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="Job not found"
      description="It may have been removed, or the link is wrong."
      action={<ButtonLink href="/jobs">Back to jobs</ButtonLink>}
    />
  );
}
