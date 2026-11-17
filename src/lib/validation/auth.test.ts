import { describe, expect, it } from "vitest";
import { changePasswordSchema, loginSchema, signupSchema } from "./auth";

const firstError = (
  r: { error?: { issues: { path: PropertyKey[]; message: string }[] } },
  field: string,
) => r.error?.issues.find((i) => i.path[0] === field)?.message;

describe("auth schemas", () => {
  it("normalises the login email", () => {
    expect(
      loginSchema.parse({ email: " Me@Example.COM ", password: "x" }).email,
    ).toBe("me@example.com");
  });

  it("requires every sign-up field and a long enough password", () => {
    const r = signupSchema.safeParse({
      businessName: "",
      name: "",
      email: "nope",
      password: "short",
    });
    expect(firstError(r, "businessName")).toBe("Business name is required");
    expect(firstError(r, "name")).toBe("Your name is required");
    expect(firstError(r, "email")).toBe("Enter a valid email address");
    expect(firstError(r, "password")).toBe("Use at least 8 characters");
  });

  it("checks the confirmation matches", () => {
    const r = changePasswordSchema.safeParse({
      password: "longenough",
      confirm: "different",
    });
    expect(firstError(r, "confirm")).toBe("The passwords don't match");
    expect(
      changePasswordSchema.safeParse({
        password: "longenough",
        confirm: "longenough",
      }).success,
    ).toBe(true);
  });
});
