import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/useLanguage";
import { googleCalendarUrl, type GoogleCalendarEvent } from "@/lib/google-calendar";
import { cn } from "@/lib/utils";

export function GoogleCalendarButton({
  event,
  compact = false,
  className,
}: {
  event: GoogleCalendarEvent;
  compact?: boolean | undefined;
  className?: string | undefined;
}) {
  const t = useT();
  const href = googleCalendarUrl(event);
  if (!href) return null;
  return (
    <Button
      asChild
      variant="outline"
      className={cn(
        compact
          ? "h-auto min-h-10 rounded-full px-3.5 py-2 text-[13px] font-semibold whitespace-normal text-left"
          : "min-h-12 h-auto justify-start whitespace-normal py-3 text-left",
        className,
      )}
    >
      <a href={href} target="_blank" rel="noopener noreferrer">
        <CalendarPlus className="size-4 shrink-0" aria-hidden />
        {t("home.addToGoogleCalendar")}
      </a>
    </Button>
  );
}
