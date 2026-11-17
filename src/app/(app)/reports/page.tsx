import { ChartColumn } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Reports" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Reports"
        description="Billable totals by client, job, member and date range."
      />
      <EmptyState
        icon={<ChartColumn />}
        title="Coming in Stage 7"
        description="This section is a placeholder so the navigation works."
      />
    </>
  );
}
