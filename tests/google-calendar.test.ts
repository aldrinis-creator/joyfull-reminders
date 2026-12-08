import { describe, expect, test } from "bun:test";
import { googleCalendarUrl } from "../src/lib/google-calendar";

function parameters(event: Parameters<typeof googleCalendarUrl>[0]) {
  const url = googleCalendarUrl(event);
  if (!url) throw new Error("Expected a valid Google Calendar link");
  return new URL(url).searchParams;
}

describe("manual Google Calendar export", () => {
  test("preserves the chosen reminder occurrence and notes, including Hindi and URL characters", () => {
    const params = parameters({ title: "Doctor & दवा + review", description: "Notes? x=1\nBring reports", start: new Date("2026-12-09T18:30:00+05:30") });
    expect(params.get("action")).toBe("TEMPLATE");
    expect(params.get("text")).toBe("Doctor & दवा + review");
    expect(params.get("details")).toBe("Notes? x=1\nBring reports");
    expect(params.get("dates")).toBe("20261209T130000Z/20261209T133000Z");
    expect(params.has("recur")).toBe(false);
  });
  test("exports a milestone as a timezone-independent all-day event with exclusive end", () => {
    expect(parameters({ title: "Birthday", date: "2026-12-31" }).get("dates")).toBe("20261231/20270101");
    expect(parameters({ title: "Birthday", date: "2028-02-29" }).get("dates")).toBe("20280229/20280301");
  });
  test("does not generate links for invalid dates", () => {
    expect(googleCalendarUrl({ title: "Invalid", date: "2026-02-30" })).toBeNull();
    expect(googleCalendarUrl({ title: "Invalid", start: new Date("invalid") })).toBeNull();
  });
});