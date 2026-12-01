import { z } from "zod";

const UNSAFE_DESTINATION_CHARACTERS = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u;

export function isValidDestinationInput(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const normalized = value.trim();
  return normalized.length >= 2 && normalized.length <= 120 &&
    !UNSAFE_DESTINATION_CHARACTERS.test(normalized);
}

export const enquirySchema = z.object({
  fullName: z.string().trim().min(2, "Name must contain at least 2 characters").max(120).regex(/^[^\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+$/),
  email: z.string().trim().toLowerCase().max(254).email(),
  destination: z.string().trim().min(2).max(120).refine(isValidDestinationInput, "Invalid destination"),
  travelDate: z.iso.date().optional(),
  travellers: z.number().int().min(1).max(100),
  message: z.string().trim().max(2000).regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]*$/).optional(),
}).strict();

export type TourismEnquiry = z.infer<typeof enquirySchema>;

export const agentDomains = ["growth-seo", "lead-intelligence", "booking-operations", "guest-experience"] as const;
export type AgentDomain = (typeof agentDomains)[number];

export function normalizeDestination(destination: string): string {
  if (typeof destination !== "string" || destination.length > 160 ||
      /[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(destination)) {
    throw new RangeError("Invalid destination name");
  }
  return destination.trim().replace(/\s+/g, " ");
}


/** Parse the editable traveller-count input without coercing an empty field to zero. */
export function parseTravellerCount(value: string): number | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!/^[0-9]{1,3}$/.test(normalized)) return null;
  const count = Number(normalized);
  return Number.isSafeInteger(count) && count >= 1 && count <= 100 ? count : null;
}
