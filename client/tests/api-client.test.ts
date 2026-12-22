import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiClientError } from "../src/lib/api";
import { parseRawConstraintLocally } from "../src/lib/parseConstraintHelper";

describe("Client API & Preference Helper", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("handles successful JSON responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: "ok", service: "middleground-api", timestamp: 123 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const res = await api.health();
    expect(res.status).toBe("ok");
  });

  it("throws structured ApiClientError on non-2xx JSON errors", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: "INVALID_INVITE_CODE", message: "Invalid room invite code." } }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      )
    );

    await expect(
      api.joinRoom({ inviteCode: "BAD99999", name: "Eve", lat: 12.97, lng: 77.6 })
    ).rejects.toMatchObject({
      name: "ApiClientError",
      status: 404,
      code: "INVALID_INVITE_CODE",
    } satisfies Partial<ApiClientError>);
  });

  it("throws MALFORMED_RESPONSE on invalid 2xx JSON and NETWORK_ERROR on fetch failure", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("not-json-at-all", { status: 200 })
    );
    await expect(api.health()).rejects.toMatchObject({
      code: "MALFORMED_RESPONSE",
      status: 200,
    });

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("Connection refused"));
    await expect(api.health()).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      status: 0,
    });
  });

  it("parses raw natural-language constraint previews deterministically", () => {
    const parsed = parseRawConstraintLocally(
      "Vegetarian, quiet cafe under ₹900, avoid loud, within 35 mins"
    );
    expect(parsed).toEqual({
      dietary: ["vegetarian"],
      maxBudgetINR: 900,
      vibeAvoid: ["loud"],
      vibePrefer: ["quiet"],
      maxTravelMinutes: 35,
    });
  });
});
