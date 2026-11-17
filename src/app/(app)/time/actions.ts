"use server";
/**
 * Time entry and timer Server Actions.
 *
 * Same safety pattern as clients and jobs. Additionally, every saved entry
 * gets a billing snapshot (billing type + rate) worked out HERE on the
 * server from the job's real settings, never trusted from the browser.
 */
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { repo } from "@/lib/data";
import { buildEntrySnapshot, snapshotForSave } from "@/lib/domain/billing";
import { timerToEntryTimes } from "@/lib/domain/dates";
import { getCurrentMember } from "@/lib/session/current-member";
import {
  fieldErrors,
  formDataToObject,
  type FormState,
} from "@/lib/validation/form-state";
import { timerStartSchema } from "@/lib/validation/timer";
import { timeEntrySchema } from "@/lib/validation/time-entry";
import type {
  JobId,
  Member,
  OrganisationId,
  RunningTimer,
  TimeEntryId,
} from "@/types/domain";

/** The job, its client and the organisation: everything needed to price time. */
async function loadBillingContext(orgId: OrganisationId, jobId: JobId) {
  const [job, organisation] = await Promise.all([
    repo.jobs.get(orgId, jobId),
    repo.organisations.get(orgId),
  ]);
  if (!job || !organisation) return null;
  const client = await repo.clients.get(orgId, job.clientId);
  if (!client) return null;
  return { job, client, organisation };
}

async function isActiveMember(orgId: OrganisationId, memberId: string) {
  const members = await repo.members.list(orgId);
  return members.some((m) => m.id === memberId && m.active);
}

/**
 * Where to go after saving. Only same-site paths are allowed. Otherwise a
 * crafted link could bounce people to another website ("open redirect").
 */
function safeReturnPath(value: string | undefined, fallback: string): string {
  return value && value.startsWith("/") && !value.startsWith("//")
    ? value
    : fallback;
}

// ─── Time entries ───────────────────────────────────────────────────────────

export async function createTimeEntry(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = timeEntrySchema.safeParse(values);
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values };
  }
  const { rateOverrideCents, ...fields } = parsed.data;

  const context = await loadBillingContext(orgId, fields.jobId);
  if (!context) return { errors: { jobId: "Choose a job" }, values };
  if (!(await isActiveMember(orgId, fields.memberId))) {
    return { errors: { memberId: "Choose a team member" }, values };
  }

  await repo.timeEntries.create(orgId, {
    ...fields,
    ...snapshotForSave({
      ...context,
      jobId: fields.jobId,
      overrideCents: rateOverrideCents,
    }),
  });
  redirect(safeReturnPath(values.returnTo, "/time"));
}

export async function updateTimeEntry(
  entryId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = timeEntrySchema.safeParse(values);
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values };
  }
  const { rateOverrideCents, ...fields } = parsed.data;

  const existing = await repo.timeEntries.get(orgId, entryId as TimeEntryId);
  if (!existing) return { message: "This entry no longer exists.", values };

  const context = await loadBillingContext(orgId, fields.jobId);
  if (!context) return { errors: { jobId: "Choose a job" }, values };
  if (!(await isActiveMember(orgId, fields.memberId))) {
    return { errors: { memberId: "Choose a team member" }, values };
  }

  await repo.timeEntries.update(orgId, existing.id, {
    ...fields,
    ...snapshotForSave({
      ...context,
      jobId: fields.jobId,
      existing,
      overrideCents: rateOverrideCents,
    }),
  });
  redirect(safeReturnPath(values.returnTo, "/time"));
}

export async function deleteTimeEntry(formData: FormData): Promise<void> {
  const member = await getCurrentMember();
  const entryId = formData.get("entryId");
  const returnTo = formData.get("returnTo");
  if (typeof entryId === "string") {
    await repo.timeEntries.delete(
      member.organisationId,
      entryId as TimeEntryId,
    );
  }
  redirect(
    safeReturnPath(
      typeof returnTo === "string" ? returnTo : undefined,
      "/time",
    ),
  );
}

// ─── Timers ─────────────────────────────────────────────────────────────────

/**
 * Save a running timer as a time entry. Returns false if it can't be saved
 * (ran over 24 hours, or its job no longer exists).
 */
async function saveTimerAsEntry(
  member: Member,
  timer: RunningTimer,
): Promise<boolean> {
  const orgId = member.organisationId;
  const context = await loadBillingContext(orgId, timer.jobId);
  if (!context) return false;

  const times = timerToEntryTimes(
    new Date(timer.startedAt),
    new Date(),
    context.organisation.timezone,
  );
  if (!times) return false;

  await repo.timeEntries.create(orgId, {
    jobId: timer.jobId,
    memberId: timer.memberId,
    ...times,
    description: timer.description,
    billable: true,
    ...buildEntrySnapshot(context),
  });
  return true;
}

export async function startTimer(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = timerStartSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const job = await repo.jobs.get(orgId, parsed.data.jobId);
  if (!job) return { errors: { jobId: "Choose a job" }, values };

  // Switching tasks: save the timer that's already running first.
  const running = await repo.timers.get(orgId, member.id);
  if (running) await saveTimerAsEntry(member, running);

  await repo.timers.start(orgId, {
    memberId: member.id,
    jobId: job.id,
    description: parsed.data.description,
    startedAt: new Date().toISOString(),
  });
  refresh();
  return {};
}

export async function stopTimer(): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const timer = await repo.timers.get(orgId, member.id);
  if (timer) {
    const saved = await saveTimerAsEntry(member, timer);
    if (!saved) {
      return {
        message:
          "This timer ran for over 24 hours, so it wasn't saved automatically. Discard it and log the time by hand.",
      };
    }
    await repo.timers.clear(orgId, member.id);
  }
  refresh();
  return {};
}

export async function discardTimer(): Promise<void> {
  const member = await getCurrentMember();
  await repo.timers.clear(member.organisationId, member.id);
  refresh();
}
