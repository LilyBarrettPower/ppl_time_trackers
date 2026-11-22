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
import { timerStoppedAt, timerToEntryTimes } from "@/lib/domain/dates";
import { safeReturnPath } from "@/lib/safe-path";
import { getCurrentMember } from "@/lib/session/current-member";
import {
  fieldErrors,
  formDataToObject,
  type FormState,
} from "@/lib/validation/form-state";
import { timerStartSchema, timerStopSchema } from "@/lib/validation/timer";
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
  details: { stoppedAt: Date; description: string; billable: boolean },
): Promise<boolean> {
  const orgId = member.organisationId;
  const context = await loadBillingContext(orgId, timer.jobId);
  if (!context) return false;

  const times = timerToEntryTimes(
    new Date(timer.startedAt),
    details.stoppedAt,
    context.organisation.timezone,
  );
  if (!times) return false;

  await repo.timeEntries.create(orgId, {
    jobId: timer.jobId,
    memberId: timer.memberId,
    ...times,
    description: details.description,
    billable: details.billable,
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

  // The page asks what you worked on before switching jobs (see stopTimer).
  // Getting here means it was out of date, e.g. a timer was started on
  // another device. Update the page rather than replacing that timer.
  if (await repo.timers.get(orgId, member.id)) {
    refresh();
    return {
      message: "You already have a timer running. Stop it first.",
      values,
    };
  }

  await repo.timers.start(orgId, {
    memberId: member.id,
    jobId: job.id,
    description: "",
    startedAt: new Date().toISOString(),
  });
  refresh();
  return {};
}

/**
 * Save the running timer, with the details typed after pressing Stop.
 * When switching jobs, also starts a timer on the next job.
 */
export async function stopTimer(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = timerStopSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { startedAt, stoppedMsAgo, description, billable, startJobId } =
    parsed.data;

  // Check the next job before saving anything, so it's all or nothing.
  if (startJobId && !(await repo.jobs.get(orgId, startJobId))) {
    return { message: "The job you're starting no longer exists.", values };
  }

  // It may have been stopped, or swapped for another, on another device.
  const timer = await repo.timers.get(orgId, member.id);
  if (!timer || timer.startedAt !== startedAt) {
    return {
      message:
        "This timer has already been stopped, maybe on another device. Check your time log before adding it again.",
      values,
    };
  }

  const stoppedAt = timerStoppedAt(
    new Date(timer.startedAt),
    new Date(),
    stoppedMsAgo,
  );
  const saved = await saveTimerAsEntry(member, timer, {
    stoppedAt,
    description,
    billable,
  });
  if (!saved) {
    return {
      message:
        "This timer ran for over 24 hours, so it can't be saved. Discard it and log the time by hand.",
      values,
    };
  }
  if (startJobId) {
    // Replaces the old timer, and starts from the moment you switched, so
    // time spent on the description isn't lost between the two jobs.
    await repo.timers.start(orgId, {
      memberId: member.id,
      jobId: startJobId,
      description: "",
      startedAt: stoppedAt.toISOString(),
    });
  } else {
    await repo.timers.clear(orgId, member.id);
  }
  refresh();
  return { success: "Time saved." };
}

export async function discardTimer(): Promise<void> {
  const member = await getCurrentMember();
  await repo.timers.clear(member.organisationId, member.id);
  refresh();
}
