"use server";
/**
 * Job part Server Actions. Same pattern as time entries: identify the
 * caller, validate, scope to their organisation. Anyone in the business
 * can manage parts.
 */
import { redirect } from "next/navigation";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import {
  fieldErrors,
  formDataToObject,
  type FormState,
} from "@/lib/validation/form-state";
import { jobPartSchema } from "@/lib/validation/job-part";
import type { JobId, JobPartId, OrganisationId } from "@/types/domain";

/** The GST rate to take out of prices typed incl. GST (0 if not registered). */
async function currentGstRate(orgId: OrganisationId) {
  const organisation = await repo.organisations.get(orgId);
  return organisation?.gstRegistered ? organisation.gstRateBps : 0;
}

export async function createPart(
  jobId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = jobPartSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const job = await repo.jobs.get(orgId, jobId as JobId);
  if (!job) return { message: "This job no longer exists.", values };

  await repo.jobParts.create(orgId, job.id, {
    ...parsed.data,
    gstRateBps: await currentGstRate(orgId),
  });
  redirect(`/jobs/${job.id}`);
}

export async function updatePart(
  partId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = jobPartSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const existing = await repo.jobParts.get(orgId, partId as JobPartId);
  if (!existing) return { message: "This part no longer exists.", values };

  // Prices keep the GST rate they were entered with, unless they've been
  // changed now, in which case today's rate applies.
  const pricesChanged =
    parsed.data.costCents !== existing.costCents ||
    parsed.data.costIncludesGst !== existing.costIncludesGst ||
    parsed.data.sellCents !== existing.sellCents ||
    parsed.data.sellIncludesGst !== existing.sellIncludesGst;
  await repo.jobParts.update(orgId, existing.id, {
    ...parsed.data,
    gstRateBps: pricesChanged
      ? await currentGstRate(orgId)
      : existing.gstRateBps,
  });
  redirect(`/jobs/${existing.jobId}`);
}

export async function deletePart(formData: FormData): Promise<void> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const partId = formData.get("partId");
  const part =
    typeof partId === "string"
      ? await repo.jobParts.get(orgId, partId as JobPartId)
      : null;
  if (part) await repo.jobParts.delete(orgId, part.id);
  redirect(part ? `/jobs/${part.jobId}` : "/jobs");
}
