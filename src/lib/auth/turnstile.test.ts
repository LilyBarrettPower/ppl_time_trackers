import { describe, expect, it, vi } from "vitest";
import { verifyTurnstile } from "./turnstile";

/** A stand-in for Cloudflare's siteverify endpoint. */
const cloudflare = (reply: object) =>
  vi.fn(
    async () => new Response(JSON.stringify(reply)),
  ) as unknown as typeof fetch;

const keys = { siteKey: "site", secretKey: "secret" };

describe("verifyTurnstile", () => {
  it("passes when Cloudflare confirms the token", async () => {
    const fetchImpl = cloudflare({ success: true, action: "signup" });
    expect(
      await verifyTurnstile("token", "203.0.113.5", { ...keys, fetchImpl }),
    ).toEqual({ ok: true });

    // Sends the secret, the token and the visitor's IP.
    const [, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0];
    const sent = new URLSearchParams(init.body);
    expect(sent.get("secret")).toBe("secret");
    expect(sent.get("response")).toBe("token");
    expect(sent.get("remoteip")).toBe("203.0.113.5");
  });

  it("fails when Cloudflare rejects the token", async () => {
    const fetchImpl = cloudflare({
      success: false,
      "error-codes": ["invalid-input-response"],
    });
    expect(
      (await verifyTurnstile("forged", null, { ...keys, fetchImpl })).ok,
    ).toBe(false);
  });

  it("fails without a token, without asking Cloudflare", async () => {
    const fetchImpl = cloudflare({ success: true });
    expect((await verifyTurnstile(null, null, { ...keys, fetchImpl })).ok).toBe(
      false,
    );
    expect((await verifyTurnstile("", null, { ...keys, fetchImpl })).ok).toBe(
      false,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a token made for a different action", async () => {
    const fetchImpl = cloudflare({ success: true, action: "login" });
    expect(
      (await verifyTurnstile("token", null, { ...keys, fetchImpl })).ok,
    ).toBe(false);
  });

  it("fails closed when Cloudflare can't be reached", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("network down");
    }) as unknown as typeof fetch;
    const result = await verifyTurnstile("token", null, { ...keys, fetchImpl });
    expect(result).toMatchObject({
      ok: false,
      message: expect.stringMatching(/try again/),
    });
  });

  it("refuses sign-up if only the site key is configured", async () => {
    const result = await verifyTurnstile("token", null, {
      siteKey: "site",
      secretKey: "",
    });
    expect(result).toEqual({
      ok: false,
      message: "Sign-up is temporarily unavailable.",
    });
  });

  it("does nothing when Turnstile isn't configured at all", async () => {
    expect(
      await verifyTurnstile(null, null, { siteKey: "", secretKey: "" }),
    ).toEqual({ ok: true });
  });
});
