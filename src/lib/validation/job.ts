import { z } from "zod";
import { BILLING_TYPES, JOB_STATUSES, type ClientId } from "@/types/domain";
import { idOf, optionalMoney, optionalText, requiredText } from "./fields";

/**
 * Validates the job form.
 *
 * After the field checks, two whole-form rules run:
 *  1. Fixed-price jobs must have a fixed price.
 *  2. Rates that don't belong to the chosen billing type are cleared, so
 *     switching a job from "day" to "hourly" can't leave a stale day rate
 *     behind in the data. Fixed-price jobs also have no separate budget.
 */
export const jobSchema = z
  .object({
    clientId: idOf<ClientId>("client"),
    name: requiredText("Job name", 120),
    description: optionalText(2000),
    status: z.enum(JOB_STATUSES),
    billingType: z.enum(BILLING_TYPES, "Choose a billing type"),
    hourlyRateCents: optionalMoney,
    dayRateCents: optionalMoney,
    fixedPriceCents: optionalMoney,
    budgetCents: optionalMoney,
  })
  .refine(
    (job) => job.billingType !== "fixed" || job.fixedPriceCents !== null,
    {
      message: "Fixed-price jobs need a price",
      path: ["fixedPriceCents"],
    },
  )
  .transform((job) => ({
    ...job,
    hourlyRateCents: job.billingType === "hourly" ? job.hourlyRateCents : null,
    dayRateCents: job.billingType === "day" ? job.dayRateCents : null,
    fixedPriceCents: job.billingType === "fixed" ? job.fixedPriceCents : null,
    // A fixed price IS the budget, so a separate budget would be meaningless.
    budgetCents: job.billingType === "fixed" ? null : job.budgetCents,
  }));

export type JobFormInput = z.input<typeof jobSchema>;
export type JobFormValues = z.output<typeof jobSchema>;
