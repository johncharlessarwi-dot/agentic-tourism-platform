import type { TourismEnquiry } from "./tourism";

export type LeadTemperature = "hot" | "warm" | "cold";
export type LeadScore = { score: number; temperature: LeadTemperature; reasons: string[] };

const UNSAFE_MESSAGE_CONTROLS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u;

function ownDataValue(record: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (!descriptor) return undefined;
  if (!Object.hasOwn(descriptor, "value")) throw new RangeError("Invalid enquiry");
  return descriptor.value;
}

function scoreEnquiryUnsafe(enquiry: TourismEnquiry, now = new Date()): LeadScore {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new RangeError("Invalid scoring date");
  if (!enquiry || typeof enquiry !== "object" || Array.isArray(enquiry)) throw new RangeError("Invalid enquiry");
  const prototype = Object.getPrototypeOf(enquiry);
  if (prototype !== Object.prototype && prototype !== null) throw new RangeError("Invalid enquiry");

  // The scoring helper is also exported to untyped callers. Only consume own
  // data properties so inherited fields and accessor getters cannot run.
  const travellers = ownDataValue(enquiry, "travellers");
  const travelDate = ownDataValue(enquiry, "travelDate");
  const message = ownDataValue(enquiry, "message");

  if (typeof travellers !== "number" || !Number.isSafeInteger(travellers) || travellers < 1 || travellers > 100) {
    throw new RangeError("Invalid traveller count");
  }
  if (travelDate !== undefined) {
    const parsedTravelDate = typeof travelDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(travelDate)
      ? Date.parse(travelDate + "T00:00:00Z")
      : Number.NaN;
    if (!Number.isFinite(parsedTravelDate) || new Date(parsedTravelDate).toISOString().slice(0, 10) !== travelDate) {
      throw new RangeError("Invalid travel date");
    }
  }
  if (message !== undefined && typeof message !== "string") {
    throw new RangeError("Invalid enquiry message");
  }
  if (typeof message === "string" &&
      (message.length > 2000 || UNSAFE_MESSAGE_CONTROLS.test(message))) {
    throw new RangeError("Invalid enquiry message");
  }

  let score = 30;
  const reasons = ["Complete enquiry passed validation"];

  if (travelDate) {
    const daysUntilTravel = Math.ceil((Date.parse(travelDate + "T00:00:00Z") - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / 86_400_000);
    if (daysUntilTravel >= 0 && daysUntilTravel <= 30) {
      score += 25;
      reasons.push("Travel is planned within 30 days");
    } else if (daysUntilTravel > 30 && daysUntilTravel <= 90) {
      score += 15;
      reasons.push("Travel is planned within 90 days");
    }
  }

  if (travellers >= 4) {
    score += 15;
    reasons.push("Group has at least four travellers");
  }

  const messageLength = typeof message === "string" ? message.trim().length : 0;
  if (messageLength >= 80) {
    score += 10;
    reasons.push("Guest provided detailed trip requirements");
  } else if (messageLength >= 20) {
    score += 5;
    reasons.push("Guest provided additional trip context");
  }

  const boundedScore = Math.min(100, score);
  const temperature: LeadTemperature = boundedScore >= 70 ? "hot" : boundedScore >= 45 ? "warm" : "cold";
  return { score: boundedScore, temperature, reasons };
}

export function scoreEnquiry(enquiry: TourismEnquiry, now = new Date()): LeadScore {
  try {
    return scoreEnquiryUnsafe(enquiry, now);
  } catch (error) {
    if (error instanceof RangeError) throw error;
    // Proxy reflection traps and malformed Date overrides must fail as input,
    // not escape as an unexpected server error.
    throw new RangeError("Invalid enquiry");
  }
}
