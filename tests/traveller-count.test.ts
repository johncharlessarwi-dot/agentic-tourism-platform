import { describe, expect, it } from "vitest";
import { parseTravellerCount } from "../lib/tourism";

describe("traveller count input", () => {
  it("keeps an empty editing value distinct from zero", () => {
    expect(parseTravellerCount("")).toBeNull();
    expect(parseTravellerCount("   ")).toBeNull();
  });

  it("accepts whole-number counts within the public form range", () => {
    expect(parseTravellerCount("1")).toBe(1);
    expect(parseTravellerCount("24")).toBe(24);
    expect(parseTravellerCount("100")).toBe(100);
  });

  it("rejects zero, fractional, non-finite and out-of-range values", () => {
    for (const value of ["0", "-1", "1.5", "101", "Infinity", "NaN", "abc"]) {
      expect(parseTravellerCount(value)).toBeNull();
    }
  });
});
