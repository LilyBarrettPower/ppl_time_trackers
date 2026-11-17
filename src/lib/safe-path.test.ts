import { describe, expect, it } from "vitest";
import { safeReturnPath } from "./safe-path";

describe("safeReturnPath", () => {
  it("allows same-site paths", () => {
    expect(safeReturnPath("/time?member=x", "/")).toBe("/time?member=x");
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example", // browsers treat /\ like //
    "",
    null,
    undefined,
  ])("rejects %j", (value) => {
    expect(safeReturnPath(value, "/")).toBe("/");
  });
});
