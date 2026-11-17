import { Clock } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Time" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Time"
        description="Log and review time spent on jobs."
      />
      <EmptyState
        icon={<Clock />}
        title="Coming in Stage 6"
        description="This section is a placeholder so the navigation works."
      />
    </>
  );
}
