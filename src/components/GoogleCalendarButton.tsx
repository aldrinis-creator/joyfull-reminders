import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/useLanguage";
import { googleCalendarUrl, type GoogleCalendarEvent } from "@/lib/google-calendar";

export function GoogleCalendarButton({ event }: { event: GoogleCalendarEvent }) {
  const t = useT();
  const href = googleCalendarUrl(event);
  if (!href) return null;
  return (
    <Button asChild variant="outline" className="min-h-12 h-auto justify-start whitespace-normal py-3 text-left">
      <a href={href} target="_blank" rel="noopener noreferrer">
        <CalendarPlus className="size-4 shrink-0" aria-hidden />
        {t("home.addToGoogleCalendar")}
      </a>
    </Button>
  );
}