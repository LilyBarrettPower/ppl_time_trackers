import { describe, expect, it } from "vitest";
import { mileageTripSchema, tripStartSchema } from "./mileage";

const errorFor = (
  result: { error?: { issues: { path: PropertyKey[]; message: string }[] } },
  field: string,
) => result.error?.issues.find((i) => i.path[0] === field)?.message;

describe("mileageTripSchema", () => {
  const base = {
    date: "2026-11-23",
    startOdometer: "52,957",
    endOdometer: "53 000",
    jobId: "job_portal",
    purpose: "  Site visit ",
  };

  it("parses readings with separators, and trims the purpose", () => {
    expect(mileageTripSchema.parse(base)).toEqual({
      date: "2026-11-23",
      startOdometer: 52957,
      endOdometer: 53000,
      jobId: "job_portal",
      purpose: "Site visit",
    });
  });

  it("treats an empty job as no job", () => {
    expect(mileageTripSchema.parse({ ...base, jobId: "" }).jobId).toBeNull();
  });

  it("needs both readings, as whole kilometres", () => {
    const result = mileageTripSchema.safeParse({
      ...base,
      startOdometer: "",
      endOdometer: "12.5",
    });
    expect(errorFor(result, "startOdometer")).toBe("Enter the start reading");
    expect(errorFor(result, "endOdometer")).toBe(
      "Enter whole kilometres, e.g. 84512",
    );
  });

  it("needs the end reading above the start, within one trip's reach", () => {
    expect(
      errorFor(
        mileageTripSchema.safeParse({ ...base, endOdometer: "52957" }),
        "endOdometer",
      ),
    ).toBe("Must be higher than the start reading");
    expect(
      errorFor(
        mileageTripSchema.safeParse({ ...base, endOdometer: "62957" }),
        "endOdometer",
      ),
    ).toBe("That's 10,000 km. Check the readings.");
  });
});

describe("tripStartSchema", () => {
  it("needs only the start reading", () => {
    expect(tripStartSchema.parse({ startOdometer: "52,957" })).toEqual({
      startOdometer: 52957,
      jobId: null,
      purpose: "",
    });
    expect(
      errorFor(
        tripStartSchema.safeParse({ startOdometer: "" }),
        "startOdometer",
      ),
    ).toBe("Enter the start reading");
  });
});
