import { describe, expect, it } from "vitest";
import { enquirySchema, isValidDestinationInput, normalizeDestination, parseTravellerCount } from "../lib/tourism";

describe("tourism domain", () => {
  it("accepts a valid guest enquiry", () => {
    const result = enquirySchema.safeParse({ fullName: "Asha Mushi", email: "asha@example.com", destination: "Serengeti", travellers: 2 });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid email and zero travellers", () => {
    const result = enquirySchema.safeParse({ fullName: "Asha Mushi", email: "not-an-email", destination: "Serengeti", travellers: 0 });
    expect(result.success).toBe(false);
  });

  it("normalizes repeated spaces, tabs, and newlines in destinations", () => {
    expect(normalizeDestination("  Lake   Manyara  ")).toBe("Lake Manyara");
    expect(normalizeDestination("\tLake\nManyara  ")).toBe("Lake Manyara");
  });
});

it('rejects visual direction spoofing in guest enquiries',()=>{
 const input={fullName:'Asha\u202eMushi',email:'asha@example.com',destination:'Serengeti',travellers:2};
 expect(enquirySchema.safeParse(input).success).toBe(false);
 expect(enquirySchema.safeParse({...input,fullName:'Asha Mushi',message:'trip\u2066spoof'}).success).toBe(false);
});

it('rejects malformed destination normalization input',()=>{
 expect(()=>normalizeDestination(5 as never)).toThrow(RangeError);
 expect(()=>normalizeDestination('x'.repeat(161))).toThrow(RangeError);
});

it("rejects direction overrides and control characters in normalized destinations", () => {
 expect(() => normalizeDestination("Serengeti\u202e")).toThrow(RangeError);
 expect(() => normalizeDestination("Serengeti\u0000")).toThrow(RangeError);
});

it("parses only decimal traveller counts in the supported range", () => {
 expect(parseTravellerCount(" 12 ")).toBe(12);
 expect(parseTravellerCount("001")).toBe(1);
 for (const value of ["", "0x10", "1e2", "2.0", "+2", "-1", "Infinity", "101", "1234"]) {
  expect(parseTravellerCount(value)).toBeNull();
 }
});


describe("guest destination input safety", () => {
  it("accepts trimmed, ordinary destination names", () => {
    expect(isValidDestinationInput("  Lake Manyara  ")).toBe(true);
    expect(isValidDestinationInput("Kilimanjaro")).toBe(true);
  });

  it("rejects short, oversized, non-string and control-character input", () => {
    for (const value of ["x", "x".repeat(121), "Serengeti\nAdmin", "Zanzibar\u0000Beach", "Serengeti\u202e"]) {
      expect(isValidDestinationInput(value)).toBe(false);
    }
    expect(isValidDestinationInput(42)).toBe(false);
    expect(enquirySchema.safeParse({
      fullName: "Asha Mushi",
      email: "asha@example.com",
      destination: "Serengeti\u202e",
      travellers: 2,
    }).success).toBe(false);
  });
});
