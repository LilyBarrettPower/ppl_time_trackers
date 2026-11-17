"use server";
/**
 * Client Server Actions.
 *
 * Server Actions can be called by anyone who can send a POST request, not
 * only through our forms. So every action:
 *   1. identifies the caller (getCurrentMember: real auth from Stage 9)
 *   2. validates input with Zod (never trusts the browser)
 *   3. scopes the change to the caller's organisation
 */
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import { clientSchema } from "@/lib/validation/client";
import {
  fieldErrors,
  formDataToObject,
  type FormState,
} from "@/lib/validation/form-state";
import type { ClientId } from "@/types/domain";

/**
 * Used with React's useActionState, which passes the previous state as the
 * first argument. We don't need it, hence the underscore.
 */
export async function createClient(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const values = formDataToObject(formData);

  const parsed = clientSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values };
  }

  const client = await repo.clients.create(member.organisationId, parsed.data);
  // redirect() works by throwing, so it must NOT be inside a try/catch.
  redirect(`/clients/${client.id}`);
}

/**
 * The edit page pre-fills the ID with .bind(null, clientId), so the form
 * itself only sends the fields.
 */
export async function updateClient(
  clientId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const values = formDataToObject(formData);

  const parsed = clientSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values };
  }

  const updated = await repo.clients.update(
    member.organisationId,
    clientId as ClientId,
    parsed.data,
  );
  if (!updated) {
    return { message: "This client no longer exists.", values };
  }

  redirect(`/clients/${updated.id}`);
}

/**
 * Archive or restore. Archiving hides a client from lists and pickers but
 * keeps all their jobs and time. We never hard-delete billing history.
 */
export async function setClientArchived(formData: FormData): Promise<void> {
  const member = await getCurrentMember();
  const clientId = formData.get("clientId");
  const archived = formData.get("archived") === "true";
  if (typeof clientId !== "string") return;

  await repo.clients.setArchived(
    member.organisationId,
    clientId as ClientId,
    archived,
  );
  // Re-render the current page with fresh data in the same round trip.
  refresh();
}
