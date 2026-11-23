"use server";
/**
 * Mileage Server Actions. Same safety pattern as time entries: identify
 * the caller, validate, scope to their organisation. Trips belong to the
 * member who logs them (it's their vehicle), so nobody can change another
 * member's.
 */
import { redirect } from "next/navigation";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import {
  fieldErrors,
  formDataToObject,
  type FormState,
} from "@/lib/validation/form-state";
import { mileageTripSchema } from "@/lib/validation/mileage";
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
