import { CircleCheck, Link2, Unplug } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form-alert";
import { repo } from "@/lib/data";
import { zonedParts } from "@/lib/domain/dates";
import { canManage } from "@/lib/domain/team";
import { formatDate } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import { xeroStatus } from "@/lib/xero/server";
import { disconnectXero } from "./actions";

export const metadata = { title: "Xero" };

const ERRORS: Record<string, string> = {
  declined: "Xero access wasn't approved, so nothing was connected.",
  expired: "That took too long or came from another browser. Please try again.",
  "no-organisation":
    "No Xero organisation was chosen. Please try again and pick one.",
  failed: "Xero didn't accept the connection. Please try again.",
  "not-allowed": "Only owners and admins can connect Xero.",
};

export default async function XeroSettingsPage({
  searchParams,
}: PageProps<"/settings/xero">) {
  const query = await searchParams;
  const member = await getCurrentMember();
  const status = await xeroStatus(member.organisationId);
  const canEdit = canManage(member);
  const error =
    typeof query.error === "string" ? ERRORS[query.error] : undefined;

  let connectedByName: string | undefined;
  let connectedOn: string | undefined;
  if (status.configured && status.connection) {
    const [by, organisation] = await Promise.all([
      repo.members.get(member.organisationId, status.connection.connectedBy),
      repo.organisations.get(member.organisationId),
    ]);
    connectedByName = by?.name;
    // The day it was connected in the business's time zone, not UTC.
    connectedOn = formatDate(
      zonedParts(
        new Date(status.connection.connectedAt),
        organisation?.timezone ?? "Pacific/Auckland",
      ).date,
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Settings"
        description="Business details, GST, rates and team members."
      />
      <SettingsTabs active="xero" />

      <div className="space-y-4">
        {error && <FormAlert tone="error">{error}</FormAlert>}
        {query.connected && status.configured && status.connection && (
          <FormAlert tone="success">
            Connected to {status.connection.tenantName}.
          </FormAlert>
        )}

        <Card>
          <CardHeader
            title="Xero"
            description="Send a job's time to a draft invoice in Xero, then finish the invoice there."
          />
          <CardContent className="space-y-4 text-sm">
            {!status.configured ? (
              <p className="text-muted">
                Xero isn&apos;t set up for this app yet. It needs keys from a
                Xero app (see docs/xero-setup.md).
              </p>
            ) : status.connection ? (
              <>
                <p className="flex items-start gap-2">
                  <CircleCheck
                    className="mt-0.5 size-4 shrink-0 text-success"
                    aria-hidden
                  />
                  <span>
                    Connected to{" "}
                    <span className="font-medium">
                      {status.connection.tenantName}
                    </span>
                    <span className="block text-muted">
                      {connectedByName ? `By ${connectedByName}, ` : ""}
                      {connectedOn}
                    </span>
                  </span>
                </p>
                <p className="text-muted">
                  On a job&apos;s page, use <strong>Send to Xero</strong> to add
                  its time to an invoice. Each entry is only sent once.
                </p>
                {canEdit && (
                  <form action={disconnectXero}>
                    <Button type="submit" variant="secondary">
                      <Unplug className="size-4" aria-hidden />
                      Disconnect
                    </Button>
                  </form>
                )}
              </>
            ) : canEdit ? (
              <>
                <p className="text-muted">
                  You&apos;ll log in to Xero and choose which organisation to
                  connect.
                </p>
                {/* A plain link: this leaves the app for Xero's login. */}
                <a href="/settings/xero/connect" className={buttonStyles()}>
                  <Link2 className="size-4" aria-hidden />
                  Connect to Xero
                </a>
              </>
            ) : (
              <p className="text-muted">
                Xero isn&apos;t connected. An owner or admin can connect it
                here.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
