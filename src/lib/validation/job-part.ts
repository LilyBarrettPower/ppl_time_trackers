import { z } from "zod";
import { parseQuantity } from "@/lib/domain/numbers";
import { optionalMoney, requiredText } from "./fields";

/** "incl" / "excl" from the GST choice next to a price. Excl. by default. */
const gstChoice = z
  .enum(["incl", "excl"])
  .optional()
  .default("excl")
  .transform((v) => v === "incl");

/** A blank price is $0.00. */
const price = optionalMoney.transform((cents) => cents ?? 0);

export const jobPartSchema = z.object({
  name: requiredText("Name", 200),
  quantity: z
    .string()
    .trim()
    .optional()
    .default("1")
    .transform((v, ctx) => {
      const quantity = parseQuantity(v === "" ? "1" : v);
      if (quantity === null) {
        ctx.addIssue({
          code: "custom",
          message: "Enter a quantity like 1, 3 or 2.5",
        });
        return z.NEVER;
      }
      return quantity;
    }),
  costCents: price,
  costIncludesGst: gstChoice,
  sellCents: price,
  sellIncludesGst: gstChoice,
});

export type JobPartFormValues = z.output<typeof jobPartSchema>;
