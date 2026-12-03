import type { LeadScore } from "./lead-scoring";

export type FollowUpSuggestion = {
  priority: "high" | "normal" | "low";
  suggestedAction: string;
  requiresHumanApproval: true;
};

function ownDataValue(record: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  return descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
}

/** A recommendation only: this module never sends messages or books a trip. */
export function suggestFollowUp(lead: LeadScore): FollowUpSuggestion {
  if (!lead || typeof lead !== "object" || Array.isArray(lead) ||
      (Object.getPrototypeOf(lead) !== Object.prototype && Object.getPrototypeOf(lead) !== null)) {
    throw new RangeError("Invalid lead");
  }

  // The function is also called by untyped integrations: do not execute getters
  // or accept inherited classification values from an untrusted object.
  const score = ownDataValue(lead, "score");
  const temperature = ownDataValue(lead, "temperature");
  const reasons = ownDataValue(lead, "reasons");
  if (!Number.isSafeInteger(score) || (score as number) < 0 || (score as number) > 100 ||
      !Array.isArray(reasons) || reasons.length > 20) {
    throw new RangeError("Invalid lead");
  }
  for (let index = 0; index < reasons.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(reasons, String(index));
    const reason = descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
    if (typeof reason !== "string" || reason.length > 160 || /[\u0000-\u001f\u007f]/.test(reason)) {
      throw new RangeError("Invalid lead");
    }
  }

  const expectedTemperature = (score as number) >= 70 ? "hot" : (score as number) >= 45 ? "warm" : "cold";
  if (temperature !== expectedTemperature) throw new RangeError("Invalid lead classification");

  if (temperature === "hot") {
    return { priority: "high", suggestedAction: "Review availability and prepare a personal response", requiresHumanApproval: true };
  }
  if (temperature === "warm") {
    return { priority: "normal", suggestedAction: "Clarify travel preferences before preparing a quote", requiresHumanApproval: true };
  }
  if (temperature !== "cold") throw new RangeError("Invalid lead classification");
  return { priority: "low", suggestedAction: "Ask whether the guest needs destination guidance", requiresHumanApproval: true };
}
