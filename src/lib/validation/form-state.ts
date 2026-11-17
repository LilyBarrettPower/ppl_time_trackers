import type { z } from "zod";

/**
 * What a form's Server Action sends back to the browser.
 *
 *  - `errors`:  one message per invalid field, shown under that field
 *  - `values`:  what the person typed, so the form can be refilled
 *               (React clears a form after its action runs)
 *  - `message`: a general error not tied to one field
 *  - `success`: a confirmation, for forms that stay on the same page
 */
export interface FormState {
  errors?: Record<string, string>;
  values?: Record<string, string>;
  message?: string;
  success?: string;
}

/** The first error message for each field, e.g. { name: "Name is required" }. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    errors[field] ??= issue.message;
  }
  return errors;
}

/** FormData → plain object of strings (file uploads are ignored). */
export function formDataToObject(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData) {
    // Next.js adds hidden "$ACTION_…" fields to forms; skip them.
    if (typeof value === "string" && !key.startsWith("$ACTION")) {
      values[key] = value;
    }
  }
  return values;
}

/** A copy of the form values without some fields, e.g. passwords, which must never be sent back. */
export function omitFields(
  values: Record<string, string>,
  ...names: string[]
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => !names.includes(key)),
  );
}
