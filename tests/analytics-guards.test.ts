import { describe, expect, it } from "vitest";
import { aggregateEnquiryMetrics } from "../lib/analytics";
describe("analytics input integrity", () => {
  it("rejects forged statuses and unsafe traveller counts", () => {
    expect(() => aggregateEnquiryMetrics([{ destination: "Moshi", status: "unknown" as "new", travellers: 2 }])).toThrow(/Invalid/);
    expect(() => aggregateEnquiryMetrics([{ destination: "Moshi", status: "new", travellers: NaN }])).toThrow(/Invalid/);
    expect(() => aggregateEnquiryMetrics([{ destination: "Moshi", status: "new", travellers: 101 }])).toThrow(/Invalid/);
  });
  it("preserves normal conversion metrics", () => {
    const metrics = aggregateEnquiryMetrics([{ destination: "Moshi", status: "booked", travellers: 3 }]);
    expect(metrics.conversionRate).toBe(100);
    expect(metrics.totalTravellers).toBe(3);
  });

  it("rejects blank destinations instead of silently omitting them from rankings", () => {
    for (const destination of ["", " ", "\t\n"]) {
      expect(() => aggregateEnquiryMetrics([{ destination, status: "new", travellers: 2 }])).toThrow(/Invalid/);
    }
    const metrics = aggregateEnquiryMetrics([{ destination: " Moshi  ", status: "booked", travellers: 2 }]);
    expect(metrics.topDestinations[0].destination).toBe("Moshi");
  });
  it("rejects accessor-backed and inherited record values without invoking getters", () => {
    let accessed = false;
    const accessorRecord = { destination: "Moshi", status: "new" as const, travellers: 2 };
    Object.defineProperty(accessorRecord, "destination", {
      enumerable: true,
      get() { accessed = true; throw new Error("untrusted getter executed"); }
    });
    expect(() => aggregateEnquiryMetrics([accessorRecord])).toThrow(/Invalid enquiry record/);
    expect(accessed).toBe(false);

    const inheritedRecord = Object.create({ destination: "Moshi" }) as { status: "new"; travellers: number };
    inheritedRecord.status = "new";
    inheritedRecord.travellers = 2;
    expect(() => aggregateEnquiryMetrics([inheritedRecord as never])).toThrow(/Invalid enquiry record/);
  });

  it("rejects sparse and accessor-backed dataset entries without executing getters", () => {
    expect(() => aggregateEnquiryMetrics(new Array(1) as never)).toThrow(/Invalid enquiry dataset/);
    let accessed = false;
    const records = new Array(1);
    Object.defineProperty(records, "0", {
      enumerable: true,
      get() { accessed = true; throw new Error("untrusted array getter executed"); }
    });
    expect(() => aggregateEnquiryMetrics(records as never)).toThrow(/Invalid enquiry dataset/);
    expect(accessed).toBe(false);
  });

  it("does not invoke a custom dataset iterator", () => {
    const records = [{ destination: "Moshi", status: "new" as const, travellers: 2 }];
    let accessed = false;
    Object.defineProperty(records, Symbol.iterator, {
      configurable: true,
      get() { accessed = true; throw new Error("untrusted iterator getter executed"); }
    });
    expect(aggregateEnquiryMetrics(records).totalEnquiries).toBe(1);
    expect(accessed).toBe(false);
  });
});
