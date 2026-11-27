"use server";
/**
 * Mileage Server Actions. Same safety pattern as time entries: identify
 * the caller, validate, scope to their organisation. Trips belong to the
 * member who logs them (it's their vehicle), so nobody can change another
 * member's.
 */
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { repo } from "@/lib/data";
import { todayIn } from "@/lib/domain/dates";
import { getCurrentMember } from "@/lib/session/current-member";
import {
  fieldErrors,
  formDataToObject,
  type FormState,
} from "@/lib/validation/form-state";
import { mileageTripSchema, tripStartSchema } from "@/lib/validation/mileage";
import type { JobId, MileageTripId, OrganisationId } from "@/types/domain";

/** No job is fine; a job must be a real one in this organisation. */
async function jobExists(orgId: OrganisationId, jobId: JobId | null) {
  return jobId === null || (await repo.jobs.get(orgId, jobId)) !== null;
}

export async function createTrip(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = mileageTripSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  if (!(await jobExists(orgId, parsed.data.jobId))) {
    return { errors: { jobId: "Choose a job" }, values };
  }

  await repo.mileage.createTrip(orgId, {
    ...parsed.data,
    memberId: member.id,
  });
  redirect("/mileage");
}

export async function updateTrip(
  tripId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = mileageTripSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const existing = await repo.mileage.getTrip(orgId, tripId as MileageTripId);
  if (!existing || existing.memberId !== member.id) {
    return { message: "This trip no longer exists.", values };
  }
  if (!(await jobExists(orgId, parsed.data.jobId))) {
    return { errors: { jobId: "Choose a job" }, values };
  }

  await repo.mileage.updateTrip(orgId, existing.id, {
    ...parsed.data,
    memberId: member.id,
  });
  redirect("/mileage");
}

export async function deleteTrip(formData: FormData): Promise<void> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const tripId = formData.get("tripId");
  const trip =
    typeof tripId === "string"
      ? await repo.mileage.getTrip(orgId, tripId as MileageTripId)
      : null;
  if (trip && trip.memberId === member.id) {
    await repo.mileage.deleteTrip(orgId, trip.id);
  }
  redirect("/mileage");
}

// ─── Trips in progress ──────────────────────────────────────────────────────
// Start a trip with the start reading; finish it later, even on another
// device, with the end reading. Like the timer, it's kept on the server.

export async function startTrip(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = tripStartSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  // Started on another device already: show that one rather than replace it.
  if (await repo.mileage.getOpenTrip(orgId, member.id)) {
    refresh();
    return { message: "You already have a trip in progress.", values };
  }
  if (!(await jobExists(orgId, parsed.data.jobId))) {
    return { errors: { jobId: "Choose a job" }, values };
  }
  const organisation = await repo.organisations.get(orgId);
  if (!organisation) throw new Error("Organisation not found");

  await repo.mileage.startOpenTrip(orgId, {
    ...parsed.data,
    memberId: member.id,
    // The trip is dated the day it starts, in the business's time zone.
    date: todayIn(organisation.timezone),
    startedAt: new Date().toISOString(),
  });
  refresh();
  return {};
}

export async function finishTrip(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  // It may have been finished or cancelled on another device.
  const open = await repo.mileage.getOpenTrip(orgId, member.id);
  if (!open || open.startedAt !== values.startedAt) {
    return {
      message:
        "This trip has already been finished or cancelled, maybe on another device.",
      values,
    };
  }

  // Same rules as a trip logged in one go.
  const parsed = mileageTripSchema.safeParse({
    date: open.date,
    startOdometer: String(open.startOdometer),
    endOdometer: values.endOdometer,
    jobId: open.jobId ?? "",
    purpose: values.purpose,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  await repo.mileage.createTrip(orgId, {
    ...parsed.data,
    jobId: (await jobExists(orgId, open.jobId)) ? open.jobId : null,
    memberId: member.id,
  });
  await repo.mileage.clearOpenTrip(orgId, member.id);
  refresh();
  return { success: "Trip saved." };
}

export async function cancelTrip(): Promise<void> {
  const member = await getCurrentMember();
  await repo.mileage.clearOpenTrip(member.organisationId, member.id);
  refresh();
}
