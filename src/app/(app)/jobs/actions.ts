"use server";
/**
 * Job Server Actions. Same pattern as clients: identify the caller,
 * validate with Zod, scope to the organisation. Plus one more rule:
 * the client a job belongs to must really exist in this organisation.
 */
import { redirect } from "next/navigation";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import {
  fieldErrors,
  formDataToObject,
  type FormState,
} from "@/lib/validation/form-state";
import { jobSchema } from "@/lib/validation/job";
import type { JobId } from "@/types/domain";

const CLIENT_ERROR = "Choose an active client";

export async function createJob(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = jobSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values };
  }

  // The client ID came from the browser, so check it's a real, active
  // client in this organisation, not something typed into the request.
  const client = await repo.clients.get(orgId, parsed.data.clientId);
  if (!client || client.archived) {
    return { errors: { clientId: CLIENT_ERROR }, values };
  }

  const job = await repo.jobs.create(orgId, parsed.data);
  redirect(`/jobs/${job.id}`);
}

export async function updateJob(
  jobId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = jobSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values };
  }

  const existing = await repo.jobs.get(orgId, jobId as JobId);
  if (!existing) {
    return { message: "This job no longer exists.", values };
  }

  // Moving a job to another client: that client must be active. Keeping
  // its current client is fine even if that client has since been archived.
  if (parsed.data.clientId !== existing.clientId) {
    const client = await repo.clients.get(orgId, parsed.data.clientId);
    if (!client || client.archived) {
      return { errors: { clientId: CLIENT_ERROR }, values };
    }
  }

  await repo.jobs.update(orgId, existing.id, parsed.data);
  redirect(`/jobs/${existing.id}`);
}
