import { describe, expect, it } from "vitest";
import { receiptDetailsSchema } from "@/lib/validation/receipt";
import { isJpeg, readJpeg } from "./files";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);

describe("receipt photos", () => {
  it("recognises JPEGs by their bytes", () => {
    expect(isJpeg(jpeg)).toBe(true);
    expect(isJpeg(png)).toBe(false);
    expect(isJpeg(new Uint8Array())).toBe(false);
  });

  it("accepts a JPEG upload", async () => {
    const result = await readJpeg(
      new Blob([jpeg], { type: "image/jpeg" }),
      100,
    );
    expect(result).toEqual({ ok: true, bytes: jpeg });
  });

  it("refuses missing, oversized and non-JPEG uploads", async () => {
    expect(await readJpeg(null, 100)).toMatchObject({ ok: false });
    expect(await readJpeg("text", 100)).toMatchObject({ ok: false });
    expect(await readJpeg(new Blob([jpeg]), 3)).toEqual({
      ok: false,
      message: "That photo is too large",
    });
    // Claims to be a JPEG but isn't.
    expect(
      await readJpeg(new Blob([png], { type: "image/jpeg" }), 100),
    ).toEqual({ ok: false, message: "That file isn't a photo we can use" });
  });
});

describe("receiptDetailsSchema", () => {
  it("parses the details", () => {
    expect(
      receiptDetailsSchema.parse({
        date: "2026-11-27",
        jobId: "",
        note: "  Mitre 10 ",
      }),
    ).toEqual({ date: "2026-11-27", jobId: null, note: "Mitre 10" });
  });

  it("needs a real date", () => {
    expect(receiptDetailsSchema.safeParse({ date: "2026-02-30" }).success).toBe(
      false,
    );
  });
});
