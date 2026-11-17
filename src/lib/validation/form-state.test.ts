import { describe, expect, it } from "vitest";
import { clientSchema } from "./client";
import { fieldErrors, formDataToObject } from "./form-state";

describe("fieldErrors", () => {
  it("keeps the first message per field", () => {
    const result = clientSchema.safeParse({ name: "", currency: "x" });
    expect(result.success).toBe(false);
    const errors = fieldErrors(result.error!);
    expect(errors.name).toBe("Name is required");
    expect(errors.currency).toBeDefined();
  });
});

describe("formDataToObject", () => {
  it("converts FormData to strings and drops Next.js internals", () => {
    const fd = new FormData();
    fd.set("name", "Harbour");
    fd.set("gstApplies", "on");
    fd.set("$ACTION_ID_abc123", "");
    fd.set("logo", new Blob(["x"]), "logo.png");
    expect(formDataToObject(fd)).toEqual({ name: "Harbour", gstApplies: "on" });
  });
});
