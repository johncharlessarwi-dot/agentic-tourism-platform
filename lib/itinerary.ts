export type ItineraryActivityInput = {
  day: number;
  title: string;
  startTime: string;
  endTime: string;
  location?: string;
};

export type ItineraryActivity = ItineraryActivityInput & { durationMinutes: number };
export type ItineraryDay = { day: number; activities: ItineraryActivity[] };
export type ItinerarySummary = { days: number; plannedActivities: number; plannedMinutes: number; unplannedDays: number };

export class ItineraryValidationError extends Error {}

function toMinutes(value: string): number | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Read only own data properties; never execute caller-supplied getters. */
function ownDataValue(record: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (!descriptor) return undefined;
  if (!Object.hasOwn(descriptor, "value")) throw new RangeError("Invalid itinerary");
  return descriptor.value;
}

/** Reject holes and accessor-backed array indexes instead of reading through them. */
function ownArrayItem(array: unknown[], index: number): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(array, String(index));
  if (!descriptor || !Object.hasOwn(descriptor, "value")) throw new RangeError("Invalid itinerary");
  return descriptor.value;
}

function readValidItineraryDays(days: unknown): ItineraryDay[] {
  if (!Array.isArray(days) || days.length > 30) throw new RangeError("Invalid itinerary");

  let totalActivities = 0;
  const normalizedDays: ItineraryDay[] = [];

  for (let index = 0; index < days.length; index += 1) {
    const rawDay = ownArrayItem(days, index);
    if (!isPlainRecord(rawDay)) throw new RangeError("Invalid itinerary");

    const dayNumber = ownDataValue(rawDay, "day");
    const rawActivities = ownDataValue(rawDay, "activities");
    if (dayNumber !== index + 1 || !Array.isArray(rawActivities) || rawActivities.length > 120) {
      throw new RangeError("Invalid itinerary");
    }

    totalActivities += rawActivities.length;
    if (totalActivities > 300) throw new RangeError("Invalid itinerary");

    const activities: ItineraryActivity[] = [];
    for (let activityIndex = 0; activityIndex < rawActivities.length; activityIndex += 1) {
      const rawActivity = ownArrayItem(rawActivities, activityIndex);
      if (!isPlainRecord(rawActivity)) throw new RangeError("Invalid itinerary activity");

      const activityDay = ownDataValue(rawActivity, "day");
      const title = ownDataValue(rawActivity, "title");
      const startTime = ownDataValue(rawActivity, "startTime");
      const endTime = ownDataValue(rawActivity, "endTime");
      const durationMinutes = ownDataValue(rawActivity, "durationMinutes");
      const location = ownDataValue(rawActivity, "location");

      if (activityDay !== dayNumber ||
          typeof title !== "string" || !title.trim() || title.trim().length > 160 ||
          /[\u0000-\u001f\u007f]/.test(title) ||
          typeof startTime !== "string" || typeof endTime !== "string" ||
          !Number.isSafeInteger(durationMinutes) || (durationMinutes as number) < 1 ||
          (location !== undefined && (typeof location !== "string" || !location.trim() ||
            location.trim().length > 160 || /[\u0000-\u001f\u007f]/.test(location)))) {
        throw new RangeError("Invalid itinerary activity");
      }

      const start = toMinutes(startTime);
      const end = toMinutes(endTime);
      if (start === null || end === null || end <= start || end - start !== durationMinutes) {
        throw new RangeError("Invalid itinerary activity duration");
      }

      activities.push({
        day: dayNumber as number,
        title: title.trim(),
        startTime,
        endTime,
        location: typeof location === "string" ? location.trim() : undefined,
        durationMinutes: durationMinutes as number
      });
    }

    activities.sort((left, right) => left.startTime.localeCompare(right.startTime));
    let previousEnd: number | null = null;
    for (const activity of activities) {
      const start = toMinutes(activity.startTime);
      const end = toMinutes(activity.endTime);
      if (start === null || end === null || (previousEnd !== null && start < previousEnd)) {
        throw new RangeError("Overlapping itinerary activities");
      }
      previousEnd = end;
    }

    normalizedDays.push({ day: dayNumber as number, activities });
  }

  return normalizedDays;
}

export function buildItinerary(dayCount: number, activities: ItineraryActivityInput[]): ItineraryDay[] {
  if (!Number.isInteger(dayCount) || dayCount < 1 || dayCount > 30) throw new ItineraryValidationError("Trip length must be between 1 and 30 days");
  if (!Array.isArray(activities) || activities.length > 300) throw new ItineraryValidationError("Trip activities must be limited to 300");
  const days: ItineraryDay[] = Array.from({ length: dayCount }, (_, index) => ({ day: index + 1, activities: [] }));

  for (let index = 0; index < activities.length; index += 1) {
    const rawActivity = ownArrayItem(activities, index);
    if (!isPlainRecord(rawActivity)) throw new ItineraryValidationError("Invalid activity details");

    const day = ownDataValue(rawActivity, "day");
    const title = ownDataValue(rawActivity, "title");
    const startTime = ownDataValue(rawActivity, "startTime");
    const endTime = ownDataValue(rawActivity, "endTime");
    const location = ownDataValue(rawActivity, "location");

    if (!Number.isInteger(day) || (day as number) < 1 || (day as number) > dayCount) {
      throw new ItineraryValidationError("Activity day must be between " + dayCount);
    }
    if (typeof title !== "string" || !title.trim() || title.trim().length > 160 ||
        /[\u0000-\u001f\u007f]/.test(title) ||
        typeof startTime !== "string" || typeof endTime !== "string" ||
        (location !== undefined && (typeof location !== "string" || !location.trim() ||
          location.trim().length > 160 || /[\u0000-\u001f\u007f]/.test(location)))) {
      throw new ItineraryValidationError("Invalid activity details");
    }

    const start = toMinutes(startTime);
    const end = toMinutes(endTime);
    if (start === null || end === null || end <= start) {
      throw new ItineraryValidationError("Activity times must be valid and end after they start");
    }

    days[(day as number) - 1].activities.push({
      day: day as number,
      title: title.trim(),
      startTime,
      endTime,
      location: typeof location === "string" ? location.trim() : undefined,
      durationMinutes: end - start
    });
  }

  for (const day of days) {
    day.activities.sort((left, right) => left.startTime.localeCompare(right.startTime));
    for (let index = 1; index < day.activities.length; index += 1) {
      const previousEnd = toMinutes(day.activities[index - 1].endTime)!;
      const currentStart = toMinutes(day.activities[index].startTime)!;
      if (currentStart < previousEnd) throw new ItineraryValidationError("Activities overlap on day " + day.day);
    }
  }
  return days;
}

export function summarizeItinerary(days: ItineraryDay[]): ItinerarySummary {
  const validDays = readValidItineraryDays(days);
  return {
    days: validDays.length,
    plannedActivities: validDays.reduce((count, day) => count + day.activities.length, 0),
    plannedMinutes: validDays.reduce((minutes, day) => minutes + day.activities.reduce((total, activity) => total + activity.durationMinutes, 0), 0),
    unplannedDays: validDays.filter((day) => day.activities.length === 0).length,
  };
}

/** Advisory free-time calculation; excludes overnight time and does not book transfers. */
export function summarizeItineraryGaps(days: ItineraryDay[]): { freeMinutesBetweenActivities: number; gaps: number } {
  const validDays = readValidItineraryDays(days);
  let freeMinutesBetweenActivities = 0;
  let gaps = 0;
  for (const day of validDays) {
    for (let index = 1; index < day.activities.length; index += 1) {
      const previousEnd = toMinutes(day.activities[index - 1].endTime);
      const nextStart = toMinutes(day.activities[index].startTime);
      if (previousEnd === null || nextStart === null || nextStart < previousEnd) throw new Error("Invalid itinerary gap");
      if (nextStart > previousEnd) {
        freeMinutesBetweenActivities += nextStart - previousEnd;
        gaps += 1;
      }
    }
  }
  return { freeMinutesBetweenActivities, gaps };
}
