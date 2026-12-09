import { Loader2, Mic, MicOff, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/useLanguage";
import { useVoiceReminder } from "@/hooks/useVoiceReminder";
import type { ParsedReminder } from "@/lib/voice-reminder.schemas";

/** Speaks-a-reminder control on the reminder form. Always stays visible. */
export function VoiceReminderButton({ onParsed }: { onParsed: (parsed: ParsedReminder) => void }) {
  const t = useT();
  const { status, heard, errorKey, start, stop } = useVoiceReminder({ onParsed });

  const listening = status === "listening";
  const processing = status === "processing";

  return (
    <section className="bg-card shadow-card rounded-3xl p-5" aria-live="polite">
      <p className="font-semibold">{t("reminders.voiceTitle")}</p>
      <p className="text-muted-foreground mt-1 text-sm">{t("reminders.voiceHint")}</p>

      <Button
        type="button"
        size="lg"
        variant={listening ? "destructive" : "secondary"}
        className="mt-4 h-14 w-full text-base"
        disabled={processing}
        onClick={() => (listening ? stop() : start())}
      >
        {processing ? (
          <>
            <Loader2 className="size-5 animate-spin" aria-hidden /> {t("reminders.voiceProcessing")}
          </>
        ) : listening ? (
          <>
            <Square className="size-5" aria-hidden /> {t("reminders.voiceStop")}
          </>
        ) : status === "error" ? (
          <>
            <MicOff className="size-5" aria-hidden /> {t("reminders.voiceRetry")}
          </>
        ) : (
          <>
            <Mic className="size-5" aria-hidden /> {t("reminders.voiceStart")}
          </>
        )}
      </Button>

      {listening ? (
        <p className="text-primary mt-3 text-sm font-semibold">{t("reminders.voiceListening")}</p>
      ) : null}
      {heard && status !== "listening" ? (
        <p className="text-muted-foreground mt-3 text-sm">
          {t("reminders.voiceHeard", { text: heard })}
        </p>
      ) : null}
      {status === "done" ? (
        <p className="text-success mt-2 text-sm font-semibold">{t("reminders.voiceFilled")}</p>
      ) : null}
      {status === "error" ? (
        <p className="text-destructive mt-2 text-sm font-semibold">{t(errorKey)}</p>
      ) : null}
    </section>
  );
}
