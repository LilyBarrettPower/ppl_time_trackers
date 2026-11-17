"use server";
/**
 * Settings and team Server Actions.
 *
 * Same pattern as the other actions, with one extra step: a PERMISSION
 * check straight after identifying the caller. The settings pages hide
 * the forms from ordinary members, but that's only a courtesy. Anyone
 * can send a POST request to an action, so the check here is what
 * actually protects the settings.
 */
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  changeLoginEmail,
  createLogin,
  deleteLogin,
} from "@/lib/auth/accounts";
import { repo } from "@/lib/data";
import { canManage, checkMemberChange, isEmailTaken } from "@/lib/domain/team";
import { getCurrentMember } from "@/lib/session/current-member";
import { isSupabaseMode } from "@/lib/supabase/config";
import { startingPasswordSchema } from "@/lib/validation/auth";
import {
  fieldErrors,
  formDataToObject,
  omitFields,
  type FormState,
} from "@/lib/validation/form-state";
import { memberSchema, organisationSchema } from "@/lib/validation/settings";
import type { MemberId } from "@/types/domain";

const NOT_ALLOWED = "Only owners and admins can change settings.";

export async function updateOrganisation(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember(); // 1. who is asking?
  const values = formDataToObject(formData);
  if (!canManage(member)) return { message: NOT_ALLOWED, values }; // 2. allowed?

  const parsed = organisationSchema.safeParse(values); // 3. valid?
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  // 4. scoped to their organisation
  const updated = await repo.organisations.update(
    member.organisationId,
    parsed.data,
  );
  if (!updated) return { message: "Organisation not found.", values };

  // Stay on the page: re-render it with the saved values and confirm.
  refresh();
  return { success: "Settings saved." };
}

export async function createMember(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await getCurrentMember();
  const values = omitFields(formDataToObject(formData), "password");
  const orgId = actor.organisationId;
  const loginsOn = isSupabaseMode();

  // With real logins, a starting password is needed too. Validate both
  // so every problem is shown at once.
  const parsed = memberSchema.safeParse(values);
  const passwordCheck = loginsOn
    ? startingPasswordSchema.safeParse({
        password: formData.get("password") ?? "",
      })
    : null;
  if (!parsed.success || (passwordCheck && !passwordCheck.success)) {
    return {
      errors: {
        ...(passwordCheck?.error ? fieldErrors(passwordCheck.error) : {}),
        ...(parsed.error ? fieldErrors(parsed.error) : {}),
      },
      values, // never send the password back
    };
  }

  const members = await repo.members.list(orgId);
  const problem = checkMemberChange({
    actor,
    target: null,
    next: { role: parsed.data.role, active: true },
    members,
  });
  if (problem) return { message: problem, values };

  if (isEmailTaken(members, parsed.data.email)) {
    return {
      errors: { email: "Someone in the team already uses this email" },
      values,
    };
  }

  if (passwordCheck?.success) {
    // Create their login first, then the member record linked to it. If
    // the second step fails, remove the login so nothing is left half-made.
    const login = await createLogin(
      parsed.data.email,
      passwordCheck.data.password,
    );
    if (!login.ok) {
      return login.field
        ? { errors: { [login.field]: login.message }, values }
        : { message: login.message, values };
    }
    try {
      await repo.members.create(orgId, parsed.data, { userId: login.userId });
    } catch (error) {
      await deleteLogin(login.userId);
      throw error;
    }
  } else {
    await repo.members.create(orgId, parsed.data);
  }
  // A redirect only renders the new page, not the shared layout. The
  // "Viewing as" switcher lives in the layout, so ask for it to be
  // re-rendered too, or the new person wouldn't appear in it.
  revalidatePath("/", "layout");
  redirect("/settings/team");
}

export async function updateMember(
  memberId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await getCurrentMember();
  const values = formDataToObject(formData);
  const orgId = actor.organisationId;

  const parsed = memberSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const members = await repo.members.list(orgId);
  const target = members.find((m) => m.id === memberId);
  if (!target) return { message: "This member no longer exists.", values };

  const problem = checkMemberChange({
    actor,
    target,
    next: { role: parsed.data.role, active: target.active },
    members,
  });
  if (problem) return { message: problem, values };

  if (isEmailTaken(members, parsed.data.email, target.id)) {
    return {
      errors: { email: "Someone in the team already uses this email" },
      values,
    };
  }

  // Their email is also their login: change the login first, so a clash
  // with another account stops us before anything is saved.
  if (isSupabaseMode() && parsed.data.email !== target.email) {
    const loginError = await changeLoginEmail(
      orgId,
      target.id,
      parsed.data.email,
    );
    if (loginError) return { errors: { email: loginError }, values };
  }

  await repo.members.update(orgId, target.id, parsed.data);
  revalidatePath("/", "layout"); // names and roles show in the switcher
  redirect("/settings/team");
}

/**
 * Deactivate or reactivate a member. Deactivated members can't sign in
 * (or be picked in "Viewing as"), but their logged time stays in reports.
 */
export async function setMemberActive(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await getCurrentMember();
  const orgId = actor.organisationId;
  const memberId = formData.get("memberId");
  const active = formData.get("active") === "true";
  if (typeof memberId !== "string") return { message: "Missing member." };

  const members = await repo.members.list(orgId);
  const target = members.find((m) => m.id === memberId);
  if (!target) return { message: "This member no longer exists." };

  const problem = checkMemberChange({
    actor,
    target,
    next: { role: target.role, active },
    members,
  });
  if (problem) return { message: problem };

  // Any running timer is left alone (not discarded), so no work is lost
  // if the member is reactivated later.
  await repo.members.setActive(orgId, target.id as MemberId, active);

  refresh();
  return {
    success: active
      ? `${target.name} has been reactivated.`
      : `${target.name} has been deactivated.`,
  };
}
