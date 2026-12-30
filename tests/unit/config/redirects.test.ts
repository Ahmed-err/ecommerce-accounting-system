import { describe, expect, it } from "vitest";

describe("redirects", () => {
  it("sends the bare domain to www and keeps the path", async () => {
    const { default: config } = await import("../../../next.config.mjs");
    const rule = (await config.redirects()).find((r: { has?: unknown }) => r.has);
    expect(rule).toMatchObject({
      source: "/:path*",
      has: [{ type: "host", value: "himmat.store" }],
      destination: "https://www.himmat.store/:path*",
      permanent: true,
    });
  });
});
