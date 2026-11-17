import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { MemberId, OrganisationId } from "@/types/domain";

/**
 * Managing LOGINS (Supabase Auth users), as opposed to member records.
 * These use the secret admin key, so they must only ever be called after
 * the caller's permissions have been checked.
 */

export type LoginResult =
  | { ok: true; userId: string }
  | { ok: false; field: "email" | "password" | null; message: string };

/** Turn Supabase Auth errors into messages for a person. */
function explain(error: { code?: string; message: string }): LoginResult {
  switch (error.code) {
    case "email_exists":
    case "user_already_exists":
      return {
        ok: false,
        field: "email",
        message: "An account with this email already exists",
      };
    case "weak_password":
      return { ok: false, field: "password", message: error.message };
    case "email_address_invalid":
      return {
        ok: false,
        field: "email",
        message: "Enter a valid email address",
      };
    default:
      return {
        ok: false,
        field: null,
        message: `Couldn't create the login: ${error.message}`,
      };
  }
}

/**
 * Create a login with a password, already confirmed. Confirming here means
 * no confirmation email is needed (Supabase's built-in email service only
 * sends to your own team unless you set up an email provider).
 */
export async function createLogin(
  email: string,
  password: string,
): Promise<LoginResult> {
  const { data, error } =
    await createSupabaseAdminClient().auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
  if (error || !data.user)
    return explain(error ?? { message: "Unknown error" });
  return { ok: true, userId: data.user.id };
}

/** Undo createLogin when the next step fails, so no orphan login is left. */
export async function deleteLogin(userId: string): Promise<void> {
  await createSupabaseAdminClient().auth.admin.deleteUser(userId);
}

/**
 * Keep a member's login email in step with their member record.
 * Returns an error message, or null on success (or if they have no login).
 */
export async function changeLoginEmail(
  orgId: OrganisationId,
  memberId: MemberId,
  email: string,
): Promise<string | null> {
  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("members")
    .select("user_id")
    .eq("organisation_id", orgId)
    .eq("id", memberId)
    .maybeSingle<{ user_id: string | null }>();
  if (!row?.user_id) return null;

  const { error } = await admin.auth.admin.updateUserById(row.user_id, {
    email,
    email_confirm: true,
  });
  if (!error) return null;
  const result = explain(error);
  return result.ok ? null : result.message;
}
