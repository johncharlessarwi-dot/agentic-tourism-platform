import { describe, expect, it } from "vitest";
import { GET } from "../app/api/health/route";

describe("health endpoint", () => {
  it("returns an uncached health response", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("safarios-platform");
    expect(typeof body.timestamp).toBe("string");
  });

  it("exposes only the documented operational fields", async () => {
    const body = await GET().json();
    expect(Object.keys(body).sort()).toEqual(["service", "status", "timestamp", "version"]);
  });
});
