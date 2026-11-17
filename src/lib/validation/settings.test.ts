import { describe, expect, it } from "vitest";
import { memberSchema, organisationSchema } from "./settings";

const errorFor = (
  result: { error?: { issues: { path: PropertyKey[]; message: string }[] } },
  field: string,
) => result.error?.issues.find((i) => i.path[0] === field)?.message;

describe("organisationSchema", () => {
  const valid = {
    name: " Demo Contracting Ltd ",
    gstRegistered: "on",
    gstRateBps: "15",
    hoursPerDay: "7.5",
    timezone: "Pacific/Auckland",
    currency: "nzd",
    defaultHourlyRateCents: "95",
    defaultDayRateCents: "",
  };

  it("converts form text into domain values", () => {
    expect(organisationSchema.parse(valid)).toEqual({
      name: "Demo Contracting Ltd",
      gstRegistered: true,
      gstRateBps: 1500,
      hoursPerDay: 7.5,
      timezone: "Pacific/Auckland",
      currency: "NZD",
      defaultHourlyRateCents: 9500,
      defaultDayRateCents: null,
    });
  });

  it("treats a missing checkbox as not GST registered", () => {
    expect(
      organisationSchema.parse({ ...valid, gstRegistered: undefined })
        .gstRegistered,
    ).toBe(false);
  });

  it("explains bad values", () => {
    const result = organisationSchema.safeParse({
      ...valid,
      name: "",
      gstRateBps: "150",
      hoursPerDay: "30",
      timezone: "Nowhere/Land",
    });
    expect(errorFor(result, "name")).toBe("Business name is required");
    expect(errorFor(result, "gstRateBps")).toMatch(/percentage/);
    expect(errorFor(result, "hoursPerDay")).toMatch(/between 1 and 24/);
    expect(errorFor(result, "timezone")).toMatch(/time zone/);
  });
});

describe("memberSchema", () => {
  it("lower-cases the email", () => {
    expect(
      memberSchema.parse({
        name: "Riley",
        email: " Riley@Example.com ",
        role: "admin",
      }),
    ).toEqual({ name: "Riley", email: "riley@example.com", role: "admin" });
  });

  it("requires a name, a valid email and a known role", () => {
    const result = memberSchema.safeParse({
      name: "",
      email: "nope",
      role: "boss",
    });
    expect(errorFor(result, "name")).toBe("Name is required");
    expect(errorFor(result, "email")).toBe("Enter a valid email address");
    expect(errorFor(result, "role")).toBe("Choose a role");
    expect(
      errorFor(
        memberSchema.safeParse({ name: "A", email: "", role: "member" }),
        "email",
      ),
    ).toBe("Email is required");
  });
});
