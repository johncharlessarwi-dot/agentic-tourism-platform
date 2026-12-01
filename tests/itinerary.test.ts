import { describe, expect, it } from "vitest";
import { buildItinerary, summarizeItinerary, summarizeItineraryGaps } from "../lib/itinerary";

describe("itinerary planner", () => {
  it("creates all requested days and sorts activities by start time", () => {
    const result = buildItinerary(2, [
      { day: 1, title: "Afternoon walk", startTime: "14:00", endTime: "15:00" },
      { day: 1, title: "Breakfast", startTime: "08:00", endTime: "09:00" }
    ]);
    expect(result).toHaveLength(2);
    expect(result[0].activities[0].title).toBe("Breakfast");
    expect(result[0].activities[1].durationMinutes).toBe(60);
  });
  it("rejects activities outside the trip", () => {
    expect(() => buildItinerary(2, [{ day: 3, title: "Hike", startTime: "08:00", endTime: "10:00" }])).toThrow(/day must be/);
  });
  it("rejects invalid or reversed times", () => {
    expect(() => buildItinerary(1, [{ day: 1, title: "Tour", startTime: "10:00", endTime: "09:00" }])).toThrow(/times must be valid/);
  });
  it("rejects overlapping activities", () => {
    expect(() => buildItinerary(1, [
      { day: 1, title: "Museum", startTime: "09:00", endTime: "11:00" },
      { day: 1, title: "Transfer", startTime: "10:30", endTime: "12:00" }
    ])).toThrow(/overlap/);
  });
  it("reports gaps between activities without counting overnight or leading free time", () => {
    const days = buildItinerary(2, [
      { day: 1, title: "Morning safari", startTime: "08:00", endTime: "10:00" },
      { day: 1, title: "Lunch", startTime: "11:30", endTime: "12:30" },
      { day: 1, title: "Museum", startTime: "12:30", endTime: "14:00" },
      { day: 2, title: "Lake visit", startTime: "09:00", endTime: "11:00" }
    ]);
    expect(summarizeItineraryGaps(days)).toEqual({ freeMinutesBetweenActivities: 90, gaps: 1 });
  });

  it("returns zero gaps for an empty itinerary", () => {
    expect(summarizeItineraryGaps(buildItinerary(2, []))).toEqual({ freeMinutesBetweenActivities: 0, gaps: 0 });
  });

  it("rejects blank optional activity locations", () => {
    expect(() => buildItinerary(1, [{ day: 1, title: "Safari", startTime: "08:00", endTime: "10:00", location: "   " }])).toThrow(/Invalid activity details/);
  });
  it("trims activity locations and validates the normalized length", () => {
    const days = buildItinerary(1, [{ day: 1, title: "Safari", startTime: "08:00", endTime: "10:00", location: "  Serengeti Gate  " }]);
    expect(days[0].activities[0].location).toBe("Serengeti Gate");
    expect(() => buildItinerary(1, [{ day: 1, title: "Safari", startTime: "08:00", endTime: "10:00", location: "x".repeat(161) }])).toThrow(/Invalid activity details/);
  });
  it("limits trip length", () => {
    expect(() => buildItinerary(31, [])).toThrow(/between 1 and 30/);
  });
});

it('does not echo unknown properties from untrusted activity objects',()=>{
 const days=buildItinerary(1,[{day:1,title:'Safari',startTime:'08:00',endTime:'09:00',isAdmin:true} as never]);
 expect(days[0].activities[0]).not.toHaveProperty('isAdmin');
});

it('rejects malformed or oversized itinerary summaries',()=>{
 expect(()=>summarizeItinerary(null as never)).toThrow(RangeError);
 expect(()=>summarizeItinerary(Array(31).fill({day:1,activities:[]}))).toThrow(RangeError);
});

it('rejects malformed gap-analysis input',()=>{
 expect(()=>summarizeItineraryGaps([{day:1,activities:null}] as never)).toThrow(RangeError);
});

describe("summary validation", () => {
  const valid = buildItinerary(1, [{ day: 1, title: "Safari", startTime: "08:00", endTime: "10:00" }]);

  it("rejects a duration that does not match the activity times", () => {
    const malformed = [{ ...valid[0], activities: [{ ...valid[0].activities[0], durationMinutes: 30 }] }];
    expect(() => summarizeItinerary(malformed)).toThrow(RangeError);
    expect(() => summarizeItineraryGaps(malformed)).toThrow(RangeError);
  });

  it("rejects non-positive and non-finite durations", () => {
    for (const durationMinutes of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const malformed = [{ ...valid[0], activities: [{ ...valid[0].activities[0], durationMinutes }] }];
      expect(() => summarizeItinerary(malformed)).toThrow(RangeError);
    }
  });

  it("rejects non-sequential day identifiers and overlapping summary activities", () => {
    expect(() => summarizeItinerary([{ ...valid[0], day: 2 }])).toThrow(RangeError);
    const overlapping = buildItinerary(1, [
      { day: 1, title: "Morning", startTime: "08:00", endTime: "10:00" },
      { day: 1, title: "Transfer", startTime: "10:00", endTime: "11:00" }
    ]);
    const malformed = [{ ...overlapping[0], activities: [
      overlapping[0].activities[0],
      { ...overlapping[0].activities[1], startTime: "09:30", endTime: "10:30", durationMinutes: 60 }
    ] }];
    expect(() => summarizeItinerary(malformed)).toThrow(RangeError);
  });
});


describe("summary text and aggregate bounds", () => {
  const valid = buildItinerary(1, [{ day: 1, title: "Safari", startTime: "08:00", endTime: "10:00", location: "Serengeti" }]);

  it("rejects oversized or control-character activity titles and locations", () => {
    const activity = valid[0].activities[0];
    for (const malformed of [
      { ...activity, title: "x".repeat(161) },
      { ...activity, title: "Safari\nAdmin" },
      { ...activity, location: "x".repeat(161) },
      { ...activity, location: "Serengeti\u0000Gate" },
      { ...activity, location: "   " }
    ]) {
      expect(() => summarizeItinerary([{ day: 1, activities: [malformed] }])).toThrow(RangeError);
    }
  });

  it("rejects summary totals above the builder's 300-activity limit", () => {
    const oversized = Array.from({ length: 30 }, (_, dayIndex) => ({
      day: dayIndex + 1,
      activities: Array.from({ length: 11 }, (_, activityIndex) => ({
        day: dayIndex + 1,
        title: "Activity " + activityIndex,
        startTime: "00:" + String(activityIndex).padStart(2, "0"),
        endTime: "00:" + String(activityIndex + 1).padStart(2, "0"),
        durationMinutes: 1
      }))
    }));
    expect(() => summarizeItinerary(oversized)).toThrow(RangeError);
    expect(() => summarizeItineraryGaps(oversized)).toThrow(RangeError);
  });
});


describe("untrusted itinerary record safety", () => {
  it("rejects accessor-backed day and activity fields without executing getters", () => {
    for (const key of ["day", "activities"]) {
      let accessed = false;
      const day: Record<string, unknown> = { day: 1, activities: [] };
      Object.defineProperty(day, key, {
        configurable: true,
        get() {
          accessed = true;
          throw new Error("untrusted getter executed");
        }
      });
      expect(() => summarizeItinerary([day] as never)).toThrow(RangeError);
      expect(accessed).toBe(false);
    }

    for (const key of ["day", "title", "startTime", "endTime", "durationMinutes", "location"]) {
      let accessed = false;
      const activity: Record<string, unknown> = {
        day: 1,
        title: "Safari",
        startTime: "08:00",
        endTime: "10:00",
        durationMinutes: 120,
        location: "Serengeti"
      };
      Object.defineProperty(activity, key, {
        configurable: true,
        get() {
          accessed = true;
          throw new Error("untrusted getter executed");
        }
      });
      expect(() => summarizeItinerary([{ day: 1, activities: [activity] }] as never)).toThrow(RangeError);
      expect(accessed).toBe(false);
    }
  });

  it("rejects sparse day, activity and builder input arrays", () => {
    expect(() => summarizeItinerary(new Array(1) as never)).toThrow(RangeError);
    expect(() => summarizeItinerary([{ day: 1, activities: new Array(1) }] as never)).toThrow(RangeError);
    expect(() => buildItinerary(1, new Array(1) as never)).toThrow(RangeError);
  });

  it("rejects inherited and exotic day and activity records", () => {
    const inheritedDay = Object.assign(Object.create({ day: 1 }), { activities: [] });
    expect(() => summarizeItinerary([inheritedDay] as never)).toThrow(RangeError);

    const exoticActivity = Object.assign(new Date(), {
      day: 1,
      title: "Safari",
      startTime: "08:00",
      endTime: "10:00",
      durationMinutes: 120
    });
    expect(() => summarizeItinerary([{ day: 1, activities: [exoticActivity] }] as never)).toThrow(RangeError);
  });

  it("does not execute accessors while building from untrusted activity input", () => {
    let accessed = false;
    const activity: Record<string, unknown> = {
      day: 1,
      title: "Safari",
      startTime: "08:00",
      endTime: "10:00"
    };
    Object.defineProperty(activity, "title", {
      configurable: true,
      get() {
        accessed = true;
        throw new Error("untrusted getter executed");
      }
    });

    expect(() => buildItinerary(1, [activity] as never)).toThrow(RangeError);
    expect(accessed).toBe(false);
  });
});
