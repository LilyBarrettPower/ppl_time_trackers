"use server";
/**
 * Sign in, sign up, sign out and change password.
 *
 * Supabase stores the login in cookies. These actions run on the server,
 * where the Supabase server client can write those cookies onto the
 * response, so the browser never handles tokens itself.
 */
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeReturnPath } from "@/lib/safe-path";
import { isSupabaseMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  changePasswordSchema,
  loginSchema,
  signupSchema,
} from "@/lib/validation/auth";
import {
  fieldErrors,
  formDataToObject,
  omitFields,
  type FormState,
} from "@/lib/validation/form-state";
import { createLogin, deleteLogin } from "./accounts";
import { verifyTurnstile } from "./turnstile";

const SAMPLE_MODE = "Logins are off: the app is using sample data.";

/** Never send passwords back to the browser, even to refill a form. */
const withoutPasswords = (values: Record<string, string>) =>
  omitFields(values, "password", "confirm", "turnstileToken");

export async function signIn(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formDataToObject(formData);
  const safeValues = withoutPasswords(values);
  if (!isSupabaseMode()) return { message: SAMPLE_MODE, values: safeValues };

  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values: safeValues };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // Deliberately vague: don't reveal whether the email has an account.
    return {
      message:
        error.code === "invalid_credentials"
          ? "Email or password is incorrect."
          : `Couldn't sign in: ${error.message}`,
      values: safeValues,
    };
  }

  revalidatePath("/", "layout");
  redirect(safeReturnPath(values.next, "/"));
}

export async function signUp(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formDataToObject(formData);
  const safeValues = withoutPasswords(values);
  if (!isSupabaseMode()) return { message: SAMPLE_MODE, values: safeValues };

  const parsed = signupSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values: safeValues };
  }
  const { businessName, name, email, password } = parsed.data;

  // 0. Are they human? (Cloudflare Turnstile.) Checked before anything is
  // created, so bots can't fill the database with accounts.
  const ip = (await headers()).get("cf-connecting-ip");
  const human = await verifyTurnstile(formData.get("turnstileToken"), ip);
  if (!human.ok) return { message: human.message, values: safeValues };

  // 1. Create the login.
  const login = await createLogin(email, password);
  if (!login.ok) {
    return login.field
      ? { errors: { [login.field]: login.message }, values: safeValues }
      : { message: login.message, values: safeValues };
  }

  // 2. Sign in as them (this sets the login cookies).
  const supabase = await createSupabaseServerClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    await deleteLogin(login.userId);
    return {
      message: `Couldn't sign in: ${signInError.message}`,
      values: safeValues,
    };
  }

  // 3. Create their business, with them as owner (one database transaction).
  const { error: orgError } = await supabase.rpc("create_organisation", {
    org_name: businessName,
    member_name: name,
  });
  if (orgError) {
    // Undo steps 1–2 so a retry starts clean.
    await supabase.auth.signOut();
    await deleteLogin(login.userId);
    return {
      message: `Couldn't create your business: ${orgError.message}`,
      values: safeValues,
    };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signOut(): Promise<void> {
  if (isSupabaseMode()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect(isSupabaseMode() ? "/login" : "/");
}

export async function changePassword(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!isSupabaseMode()) return { message: SAMPLE_MODE };

  const parsed = changePasswordSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  // Acts on the logged-in user's own login only.
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error) {
    return error.code === "same_password"
      ? { errors: { password: "That's your current password" } }
      : { message: `Couldn't change your password: ${error.message}` };
  }
  return { success: "Password changed." };
}
