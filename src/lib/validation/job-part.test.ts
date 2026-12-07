import { describe, expect, it } from "vitest";
import { jobPartSchema } from "./job-part";

describe("jobPartSchema", () => {
  it("treats blank prices as $0.00, excl. GST, quantity 1", () => {
    expect(
      jobPartSchema.parse({
        name: " Cable ",
        quantity: "",
        costCents: "",
        sellCents: "",
      }),
    ).toEqual({
      name: "Cable",
      quantity: 1,
      costCents: 0,
      costIncludesGst: false,
      sellCents: 0,
      sellIncludesGst: false,
    });
  });

  it("parses prices and the GST choice for each", () => {
    expect(
      jobPartSchema.parse({
        name: "Breaker",
        quantity: "2.5",
        costCents: "34.50",
        costIncludesGst: "incl",
        sellCents: "45",
        sellIncludesGst: "excl",
      }),
    ).toMatchObject({
      quantity: 2.5,
      costCents: 3450,
      costIncludesGst: true,
      sellCents: 4500,
      sellIncludesGst: false,
    });
  });

  it("explains what's wrong", () => {
    const result = jobPartSchema.safeParse({
      name: "",
      quantity: "0",
      costCents: "abc",
    });
    const message = (field: string) =>
      result.error?.issues.find((i) => i.path[0] === field)?.message;
    expect(message("name")).toBe("Name is required");
    expect(message("quantity")).toBe("Enter a quantity like 1, 3 or 2.5");
    expect(message("costCents")).toBe("Enter an amount like 85 or 85.50");
  });
});
