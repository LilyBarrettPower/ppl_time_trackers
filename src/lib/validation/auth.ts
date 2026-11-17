import { z } from "zod";
import { requiredText } from "./fields";

const email = z
  .string()
  .trim()
  .min(1, "Email is required")
  .pipe(z.email("Enter a valid email address"))
  .transform((v) => v.toLowerCase());

/**
 * At least 8 characters. 72 is a limit of the hashing method Supabase uses
 * (bcrypt), which ignores anything longer.
 */
export const newPassword = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use 72 characters or fewer");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

export const signupSchema = z.object({
  businessName: requiredText("Business name", 120),
  name: requiredText("Your name", 120),
  email,
  password: newPassword,
});

export const changePasswordSchema = z
  .object({
    password: newPassword,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "The passwords don't match",
  });

/** Only the starting password: the rest of the add-member form is memberSchema. */
export const startingPasswordSchema = z.object({ password: newPassword });
