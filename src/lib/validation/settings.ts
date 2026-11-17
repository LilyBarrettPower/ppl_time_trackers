import { z } from "zod";
import { isValidTimeZone } from "@/lib/domain/dates";
import { parseHoursPerDay, parsePercent } from "@/lib/domain/numbers";
import { MEMBER_ROLES } from "@/types/domain";
import { checkbox, currencyCode, optionalMoney, requiredText } from "./fields";

/** Business settings form. Percent and hours arrive as text and come out as numbers. */
export const organisationSchema = z.object({
  name: requiredText("Business name", 120),
  gstRegistered: checkbox,
  gstRateBps: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const bps = parsePercent(v);
      if (bps === null) {
        ctx.addIssue({ code: "custom", message: "Enter a percentage like 15" });
        return z.NEVER;
      }
      return bps;
    }),
  hoursPerDay: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const hours = parseHoursPerDay(v);
      if (hours === null) {
        ctx.addIssue({
          code: "custom",
          message: "Enter hours between 1 and 24, like 8 or 7.5",
        });
        return z.NEVER;
      }
      return hours;
    }),
  timezone: z
    .string()
    .trim()
    .refine(isValidTimeZone, "Choose a time zone from the list"),
  currency: currencyCode,
  defaultHourlyRateCents: optionalMoney,
  defaultDayRateCents: optionalMoney,
});

/** Add/edit member form. */
export const memberSchema = z.object({
  name: requiredText("Name", 120),
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .pipe(z.email("Enter a valid email address"))
    .transform((v) => v.toLowerCase()),
  role: z.enum(MEMBER_ROLES, { error: "Choose a role" }),
});

export type OrganisationFormValues = z.output<typeof organisationSchema>;
export type MemberFormValues = z.output<typeof memberSchema>;
