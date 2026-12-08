import { icsDate } from "@/lib/ics";

export type GoogleCalendarEvent = {
  title: string;
  description?: string | null;
} & ({ start: Date; date?: never } | { date: string; start?: never });

/** Manual export of one occurrence; Google Calendar's Save confirms creation. */
export function googleCalendarUrl(event: GoogleCalendarEvent): string | null {
  let dates: string;
  if (event.date !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(event.date)) return null;
    const start = new Date(`${event.date}T00:00:00Z`);
    if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== event.date) return null;
    const end = new Date(start.getTime() + 86_400_000);
    dates = `${event.date.replaceAll("-", "")}/${end.toISOString().slice(0, 10).replaceAll("-", "")}`;
  } else {
    if (!Number.isFinite(event.start.getTime())) return null;
    dates = `${icsDate(event.start)}/${icsDate(new Date(event.start.getTime() + 30 * 60_000))}`;
  }
  const params = new URLSearchParams({ action: "TEMPLATE", text: event.title, dates });
  if (event.description) params.set("details", event.description);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}