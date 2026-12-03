import { describe, expect, it } from "vitest";
import { suggestFollowUp } from "../lib/follow-up";

describe("manual follow-up suggestions", () => {
  it("prioritizes hot leads without triggering external action", () => {
    const result = suggestFollowUp({ score: 80, temperature: "hot", reasons: [] });
    expect(result.priority).toBe("high");
    expect(result.requiresHumanApproval).toBe(true);
  });
  it("provides a guidance prompt for cold leads", () => {
    expect(suggestFollowUp({ score: 30, temperature: "cold", reasons: [] }).suggestedAction).toMatch(/guidance/);
  });
});

it("rejects unsupported lead temperature instead of silently lowering priority", () => {
  expect(() => suggestFollowUp({ temperature: "critical" as never, score: 90, reasons: [] })).toThrow(RangeError);
});

it("rejects absent lead object", () => {
  expect(() => suggestFollowUp(null as never)).toThrow(RangeError);
});

it("rejects accessor-backed lead classifications without executing getters", () => {
  let accessed = false;
  const lead = { score: 80, reasons: [] as string[] } as { score: number; temperature: "hot"; reasons: string[] };
  Object.defineProperty(lead, "temperature", {
    enumerable: true,
    get() { accessed = true; throw new Error("untrusted getter executed"); }
  });
  expect(() => suggestFollowUp(lead)).toThrow(RangeError);
  expect(accessed).toBe(false);
});

it("rejects inherited lead classifications", () => {
  const lead = Object.assign(Object.create({ temperature: "hot" }), { score: 80, reasons: [] });
  expect(() => suggestFollowUp(lead as never)).toThrow(RangeError);
});

it("rejects malformed lead scores and reason collections", () => {
  expect(() => suggestFollowUp({ score: 101, temperature: "hot", reasons: [] })).toThrow(RangeError);
  expect(() => suggestFollowUp({ score: 80, temperature: "hot", reasons: null as never })).toThrow(RangeError);
  expect(() => suggestFollowUp({ score: 80, temperature: "hot", reasons: [42] as never })).toThrow(RangeError);
});

it("rejects score and temperature combinations that would misroute follow-up priority", () => {
  expect(() => suggestFollowUp({ score: 80, temperature: "cold", reasons: [] })).toThrow(RangeError);
  expect(() => suggestFollowUp({ score: 30, temperature: "hot", reasons: [] })).toThrow(RangeError);
  expect(() => suggestFollowUp({ score: 60, temperature: "hot", reasons: [] })).toThrow(RangeError);
});

it("accepts the exact score boundaries for each follow-up temperature", () => {
  expect(suggestFollowUp({ score: 44, temperature: "cold", reasons: [] }).priority).toBe("low");
  expect(suggestFollowUp({ score: 45, temperature: "warm", reasons: [] }).priority).toBe("normal");
  expect(suggestFollowUp({ score: 69, temperature: "warm", reasons: [] }).priority).toBe("normal");
  expect(suggestFollowUp({ score: 70, temperature: "hot", reasons: [] }).priority).toBe("high");
});
