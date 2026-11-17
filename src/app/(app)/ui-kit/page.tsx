import { Plus } from "lucide-react";
import { BillingTypeBadge } from "@/components/jobs/billing-type-badge";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { GstTotalsTable } from "@/components/ui/gst-totals";
import { StatCard } from "@/components/ui/stat-card";
import { calculateTotals } from "@/lib/domain/gst";

export const metadata = { title: "UI kit" };

/**
 * A living reference of every UI component. Not linked from the nav —
 * visit /ui-kit directly. Handy for checking light/dark mode and mobile.
 */
export default function UiKitPage() {
  return (
    <>
      <PageHeader
        title="UI kit"
        description="Every building block in one place (developer reference)."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Buttons" />
          <CardContent className="flex flex-wrap gap-2">
            <Button>
              <Plus className="size-4" aria-hidden /> Primary
            </Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button size="sm">Small</Button>
            <Button disabled>Disabled</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Badges" />
          <CardContent className="flex flex-wrap gap-2">
            <Badge>Neutral</Badge>
            <Badge tone="accent">Accent</Badge>
            <Badge tone="success">Active</Badge>
            <Badge tone="warning">On hold</Badge>
            <Badge tone="danger">Over budget</Badge>
            <BillingTypeBadge type="hourly" />
            <BillingTypeBadge type="day" />
            <BillingTypeBadge type="fixed" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Form fields" />
          <CardContent className="space-y-4">
            <Field label="Client name" hint="As it should appear on invoices.">
              {(props) => (
                <Input placeholder="Harbour Software Ltd" {...props} />
              )}
            </Field>
            <Field
              label="Hourly rate (excl. GST)"
              error="Enter an amount like 85 or 85.50"
            >
              {(props) => (
                <Input defaultValue="abc" inputMode="decimal" {...props} />
              )}
            </Field>
            <Field label="Billing type">
              {(props) => (
                <Select defaultValue="hourly" {...props}>
                  <option value="hourly">Hourly</option>
                  <option value="day">Day rate</option>
                  <option value="fixed">Fixed price</option>
                </Select>
              )}
            </Field>
            <Field label="Date">
              {(props) => (
                <Input type="date" defaultValue="2026-11-17" {...props} />
              )}
            </Field>
            <Field label="Notes">
              {(props) => (
                <Textarea
                  placeholder="Anything worth remembering…"
                  {...props}
                />
              )}
            </Field>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <StatCard
              label="Time logged"
              value="42h 15m"
              detail="38h billable"
            />
            <StatCard
              label="Billable"
              value="$5,320.00"
              detail="+ $798.00 GST"
            />
          </div>
          <Card>
            <CardHeader
              title="GST totals"
              description="With GST, then zero-rated"
            />
            <CardContent className="space-y-6">
              <GstTotalsTable
                totals={calculateTotals(425000, {
                  applies: true,
                  rateBps: 1500,
                })}
              />
              <GstTotalsTable
                totals={calculateTotals(1_200_000, {
                  applies: false,
                  rateBps: 1500,
                })}
              />
            </CardContent>
          </Card>
          <EmptyState
            icon={<Plus />}
            title="No clients yet"
            description="Add your first client to start creating jobs."
            action={<Button>Add client</Button>}
          />
        </div>
      </div>
    </>
  );
}
