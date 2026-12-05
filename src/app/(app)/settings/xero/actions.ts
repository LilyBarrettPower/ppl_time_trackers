"use server";
/**
 * Xero Server Actions: disconnecting, and sending a job to an invoice.
 * Only owners and admins may use Xero; each action checks that itself.
 */
import { refresh } from "next/cache";
import { repo } from "@/lib/data";
import { todayIn } from "@/lib/domain/dates";
import { canManage } from "@/lib/domain/team";
import { getCurrentMember } from "@/lib/session/current-member";
import { deleteConnection, refreshTokens, XeroError } from "@/lib/xero/api";
import { xeroInvoiceLink, xeroSettings } from "@/lib/xero/config";
import {
  isEmptyPlan,
  listDrafts,
  planSend,
  sendToXero,
  type DraftSummary,
} from "@/lib/xero/send";
import { xeroApiFor } from "@/lib/xero/server";
import type { JobId, Member } from "@/types/domain";

const NOT_ALLOWED = "Only owners and admins can use Xero.";
const NOT_CONNECTED = "Xero isn't connected. Connect it in Settings → Xero.";

export async function disconnectXero(): Promise<void> {
  const member = await getCurrentMember();
  if (!canManage(member)) return;
  const settings = xeroSettings();
  const connection = await repo.xeroConnections.get(member.organisationId);
  if (settings && connection) {
    // Also remove the app's access on Xero's side. If that fails (e.g.
    // it was already removed in Xero), forget the connection anyway.
    try {
      const tokens = await refreshTokens(settings, connection.refreshToken);
      await deleteConnection(
        settings,
        tokens.accessToken,
        connection.connectionId,
      );
    } catch {
      // Nothing more to do.
    }
  }
  await repo.xeroConnections.remove(member.organisationId);
  refresh();
}

/** The job, its client, and what hasn't been sent to Xero yet. */
async function loadJob(member: Member, jobId: string) {
  const orgId = member.organisationId;
  const job = await repo.jobs.get(orgId, jobId as JobId);
  if (!job) return null;
  const [client, organisation, entries, exports] = await Promise.all([
    repo.clients.get(orgId, job.clientId),
    repo.organisations.get(orgId),
    repo.timeEntries.list(orgId, { jobIds: [job.id] }),
    repo.xeroExports.listForJob(orgId, job.id),
  ]);
  if (!client || !organisation) return null;
  return { job, client, organisation, plan: planSend(job, entries, exports) };
}

export type XeroOptions =
  | {
      ok: true;
      contactName: string | null;
      drafts: DraftSummary[];
      entryCount: number;
      minutes: number;
      includesFixedPrice: boolean;
    }
  | { ok: false; message: string };

/** For the Send to Xero box: what will be sent, and the client's drafts. */
export async function loadXeroOptions(jobId: string): Promise<XeroOptions> {
  const member = await getCurrentMember();
  if (!canManage(member)) return { ok: false, message: NOT_ALLOWED };
  const loaded = await loadJob(member, jobId);
  if (!loaded) return { ok: false, message: "This job no longer exists." };
  if (isEmptyPlan(loaded.plan)) {
    return {
      ok: false,
      message: "Everything on this job has already been sent to Xero.",
    };
  }
  const api = await xeroApiFor(member.organisationId);
  if (!api) return { ok: false, message: NOT_CONNECTED };

  try {
    const { contactName, drafts } = await listDrafts(api, loaded.client);
    return {
      ok: true,
      contactName,
      drafts,
      entryCount: loaded.plan.entries.length,
      minutes: loaded.plan.entries.reduce((s, e) => s + e.durationMinutes, 0),
      includesFixedPrice: loaded.plan.includeFixedPrice,
    };
  } catch (error) {
    if (error instanceof XeroError)
      return { ok: false, message: error.message };
    throw error;
  }
}

export type XeroSendResult =
  | { ok: true; invoiceNumber: string | null; link: string; lineCount: number }
  | { ok: false; message: string };

/** Adds the job's unsent time to a new draft invoice, or to an existing draft. */
export async function sendJobToXero(
  jobId: string,
  invoiceId: string | null,
): Promise<XeroSendResult> {
  const member = await getCurrentMember();
  if (!canManage(member)) return { ok: false, message: NOT_ALLOWED };
  // Worked out again here, so what's sent is up to date.
  const loaded = await loadJob(member, jobId);
  if (!loaded) return { ok: false, message: "This job no longer exists." };
  if (isEmptyPlan(loaded.plan)) {
    return {
      ok: false,
      message: "Everything on this job has already been sent to Xero.",
    };
  }
  const api = await xeroApiFor(member.organisationId);
  if (!api) return { ok: false, message: NOT_CONNECTED };

  const { job, client, organisation, plan } = loaded;
  try {
    const result = await sendToXero({
      api,
      organisation,
      client,
      job,
      plan,
      target: { invoiceId: typeof invoiceId === "string" ? invoiceId : null },
      today: todayIn(organisation.timezone),
    });
    // Remember what went, so it isn't sent again.
    const sentAt = new Date().toISOString();
    await repo.xeroExports.record(member.organisationId, [
      ...(plan.includeFixedPrice
        ? [{ jobId: job.id, timeEntryId: null, ...result, sentAt }]
        : []),
      ...plan.entries.map((e) => ({
        jobId: job.id,
        timeEntryId: e.id,
        ...result,
        sentAt,
      })),
    ]);
    refresh();
    return {
      ok: true,
      invoiceNumber: result.invoiceNumber,
      link: xeroInvoiceLink(result.invoiceId),
      lineCount: plan.entries.length + (plan.includeFixedPrice ? 1 : 0),
    };
  } catch (error) {
    if (error instanceof XeroError)
      return { ok: false, message: error.message };
    throw error;
  }
}
