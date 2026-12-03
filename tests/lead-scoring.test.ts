import { describe, expect, it } from "vitest";
import { scoreEnquiry } from "../lib/lead-scoring";
import type { TourismEnquiry } from "../lib/tourism";
const base: TourismEnquiry = { fullName: "Asha Mushi", email: "asha@example.com", destination: "Serengeti", travellers: 2 };
describe("enquiry lead scoring", () => {
 it("classifies a simple enquiry as cold", () => { expect(scoreEnquiry(base, new Date("2026-01-01T00:00:00Z")).temperature).toBe("cold"); });
 it("prioritizes near-term group enquiries with detailed requirements", () => { const result = scoreEnquiry({ ...base, travelDate: "2026-01-20", travellers: 5, message: "We need a detailed family safari itinerary with accommodation and transfers." }, new Date("2026-01-01T00:00:00Z")); expect(result.temperature).toBe("hot"); expect(result.score).toBe(75); expect(result.reasons).toHaveLength(4); });
 it("does not reward dates that have already passed", () => { expect(scoreEnquiry({ ...base, travelDate: "2025-12-01" }, new Date("2026-01-01T00:00:00Z")).score).toBe(30); });
 it("caps the score at 100", () => { const result = scoreEnquiry({ ...base, travelDate: "2026-01-10", travellers: 12, message: "x".repeat(200) }, new Date("2026-01-01T00:00:00Z")); expect(result.score).toBeLessThanOrEqual(100); });
});

it('rejects invalid scoring clocks rather than corrupting priority',()=>{
 const enquiry={fullName:'Asha',email:'asha@example.com',destination:'Serengeti',travellers:2};
 expect(()=>scoreEnquiry(enquiry as TourismEnquiry,new Date(NaN))).toThrow(RangeError);
});

it('rejects unsafe direct lead-scoring counts',()=>{
 expect(()=>scoreEnquiry({...base,travellers:-1})).toThrow(RangeError);
 expect(()=>scoreEnquiry({...base,travellers:Infinity})).toThrow(RangeError);
});

it('rejects impossible travel dates when called outside schema validation',()=>{
 expect(()=>scoreEnquiry({...base,travelDate:'2026-02-30'})).toThrow(RangeError);
});

it('rejects malformed optional messages from untyped callers',()=>{
 expect(()=>scoreEnquiry({...base,message:42 as unknown as string})).toThrow(RangeError);
});

it("does not execute accessor-backed scoring fields", () => {
  for (const key of ["travellers", "travelDate", "message"]) {
    let accessed = false;
    const enquiry = { ...base, travelDate: "2026-01-20", message: "Trip details" };
    Object.defineProperty(enquiry, key, {
      enumerable: true,
      get() {
        accessed = true;
        throw new Error("untrusted getter executed");
      },
    });
    expect(() => scoreEnquiry(enquiry as TourismEnquiry)).toThrow(RangeError);
    expect(accessed).toBe(false);
  }
});

it("rejects inherited and exotic enquiry records", () => {
  const inherited = Object.assign(Object.create({ travellers: 2 }), {
    fullName: "Asha Mushi",
    email: "asha@example.com",
    destination: "Serengeti",
  });
  expect(() => scoreEnquiry(inherited as TourismEnquiry)).toThrow(RangeError);
  expect(() => scoreEnquiry(Object.assign(new Date(), { travellers: 2 }) as never)).toThrow(RangeError);
});

it("rejects control characters and oversized direct messages", () => {
  expect(() => scoreEnquiry({ ...base, message: "trip\u202e spoof" })).toThrow(RangeError);
  expect(() => scoreEnquiry({ ...base, message: "x".repeat(2001) })).toThrow(RangeError);
});

it("rejects control characters and oversized direct messages while allowing ordinary line breaks", () => {
 expect(() => scoreEnquiry({ ...base, message: "x".repeat(2001) })).toThrow(RangeError);
 expect(() => scoreEnquiry({ ...base, message: "note\u0000injected" })).toThrow(RangeError);
 expect(() => scoreEnquiry({ ...base, message: "line one\nline two" })).not.toThrow();
});

it("fails closed when enquiry proxy reflection traps throw", () => {
  const prototypeTrap = new Proxy({}, {
    getPrototypeOf() { throw new Error("untrusted prototype trap"); }
  });
  expect(() => scoreEnquiry(prototypeTrap as never)).toThrow(RangeError);

  const descriptorTrap = new Proxy({ travellers: 2 }, {
    getOwnPropertyDescriptor() { throw new Error("untrusted descriptor trap"); }
  });
  expect(() => scoreEnquiry(descriptorTrap as TourismEnquiry)).toThrow(RangeError);
});
