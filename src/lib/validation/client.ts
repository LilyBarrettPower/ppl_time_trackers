import { z } from "zod";
import {
  checkbox,
  currencyCode,
  optionalEmail,
  optionalMoney,
  optionalText,
  requiredText,
} from "./fields";

/**
 * Validates the client form.
 * Rate fields are typed in dollars ("140") and come out as cents (14000).
 */
export const clientSchema = z.object({
  name: requiredText("Name", 120),
  contactName: optionalText(120),
  email: optionalEmail,
  phone: optionalText(40),
  address: optionalText(500),
  notes: optionalText(2000),
  currency: currencyCode,
  gstApplies: checkbox,
  defaultHourlyRateCents: optionalMoney,
  defaultDayRateCents: optionalMoney,
});

/** What the form sends (strings). */
export type ClientFormInput = z.input<typeof clientSchema>;
/** What we get after validation (cents, booleans, nulls). */
export type ClientFormValues = z.output<typeof clientSchema>;
