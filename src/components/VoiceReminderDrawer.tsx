import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Mic, MicOff, Pencil, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useT } from "@/hooks/useLanguage";
import { useVoiceReminder } from "@/hooks/useVoiceReminder";
import { supabase } from "@/integrations/supabase/client";
import {
  ALERT_PRESETS,
  categoryLabel,
  categoryMeta,
  formatDateTime,
  localDayKey,
} from "@/lib/ereminder";
import { setPendingVoiceReminder } from "@/lib/voice-reminder-draft";
import type { ParsedReminder } from "@/lib/voice-reminder.schemas";

export function VoiceReminderDrawer() {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ParsedReminder | null>(null);
  const [saving, setSaving] = useState(false);

  const voice = useVoiceReminder({
    onParsed: (parsed) => setDraft(parsed),
  });

  function openAndListen() {
    setDraft(null);
    setOpen(true);
    voice.start();
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      voice.reset();
      setDraft(null);
      setSaving(false);
    }
  }

  function resolvedSchedule(parsed: ParsedReminder) {
    const date = parsed.date ?? localDayKey();
    const time = parsed.time ?? "09:00";
    const dueAt = new Date(`${date}T${time}`);
    return Number.isNaN(dueAt.getTime()) ? new Date() : dueAt;
  }

  async function saveDraft() {
    if (!draft || saving) return;
    const title = (draft.title ?? voice.heard).trim().slice(0, 120);
    if (!title) {
      toast.error(t("reminders.errTitle"));
      return;
    }

    setSaving(true);
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setSaving(false);
      toast.error(t("reminders.errSignIn"));
      return;
    }

    const dueAt = resolvedSchedule(draft);
    const category = draft.category ?? "appointment";
    const { data: created, error } = await supabase
      .from("reminders")
      .insert({
        user_id: userId,
        title,
        category,
        description: draft.description?.slice(0, 1000) || null,
        due_at: dueAt.toISOString(),
        recurrence: draft.recurrence ?? "once",
        location: draft.location?.trim() || null,
        participants: draft.participants?.trim() || null,
        vehicle_number: draft.vehicleNumber?.trim() || null,
        institution: draft.institution?.trim() || null,
        priority: "high",
      })
      .select("id")
      .single();

    if (error || !created) {
      setSaving(false);
      toast.error(t("reminders.errSave"));
      return;
    }

    await supabase.from("reminder_alerts").insert(
      [1440, 0].map((offset) => ({
        user_id: userId,
        reminder_id: created.id,
        offset_minutes: offset,
        label: ALERT_PRESETS.find((a) => a.minutes === offset)?.label ?? null,
      })),
    );

    setSaving(false);
    void queryClient.invalidateQueries({ queryKey: ["reminders"] });
    toast.success(t("reminders.saved"));
    handleOpenChange(false);
  }

  function reviewInForm() {
    if (draft) setPendingVoiceReminder(draft);
    handleOpenChange(false);
    void navigate({ to: "/reminders/new", search: {} });
  }

  const listening = voice.status === "listening";
  const processing = voice.status === "processing";
  const previewCategory = draft?.category ?? "appointment";
  const previewMeta = categoryMeta(previewCategory);
  const previewDate = draft ? resolvedSchedule(draft) : null;

  return (
    <>
      <Button
        type="button"
        size="lg"
        variant="outline"
        onClick={openAndListen}
        className="bg-card shadow-card h-14 shrink-0 rounded-2xl px-4"
        aria-label={t("reminders.voiceTitle")}
        title={t("reminders.voiceTitle")}
      >
        <Mic className="size-5" aria-hidden />
      </Button>

      <Drawer open={open} onOpenChange={handleOpenChange}>
        <DrawerContent className="flex max-h-[85vh] flex-col">
          <DrawerHeader className="text-left">
            <DrawerTitle>{t("reminders.voiceTitle")}</DrawerTitle>
            <DrawerDescription>{t("reminders.voiceHint")}</DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 overflow-y-auto px-4 pb-6" aria-live="polite">
            {listening ? (
              <div className="bg-accent-100 text-accent-900 flex flex-col items-center gap-4 rounded-3xl px-5 py-6 text-center">
                <div className="bg-primary text-primary-foreground flex size-16 animate-pulse items-center justify-center rounded-full shadow-lifted">
                  <Mic className="size-7" aria-hidden />
                </div>
                <p className="text-base font-semibold">{t("reminders.voiceListening")}</p>
                <Button
                  type="button"
                  size="lg"
                  variant="destructive"
                  className="h-12 w-full rounded-2xl text-base"
                  onClick={voice.stop}
                >
                  <Square className="size-4" aria-hidden /> {t("reminders.voiceStop")}
                </Button>
              </div>
            ) : null}

            {processing ? (
              <div className="bg-muted flex flex-col items-center gap-3 rounded-3xl px-5 py-6 text-center">
                <Loader2 className="text-primary size-8 animate-spin" aria-hidden />
                <p className="text-base font-semibold">{t("reminders.voiceProcessing")}</p>
                {voice.heard ? (
                  <p className="text-muted-foreground text-sm">
                    {t("reminders.voiceHeard", { text: voice.heard })}
                  </p>
                ) : null}
              </div>
            ) : null}

            {voice.status === "done" && draft ? (
              <div className="space-y-3">
                {voice.heard ? (
                  <p className="text-muted-foreground text-sm">
                    {t("reminders.voiceHeard", { text: voice.heard })}
                  </p>
                ) : null}
                <div className="bg-card border-border rounded-3xl border p-4 shadow-card">
                  <p className="text-muted-foreground text-xs font-semibold uppercase">
                    {previewMeta.emoji} {categoryLabel(previewCategory)}
                  </p>
                  <p className="mt-1 text-lg font-semibold">
                    {draft.title || voice.heard}
                  </p>
                  {previewDate ? (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {formatDateTime(previewDate)}
                    </p>
                  ) : null}
                  {draft.location ? (
                    <p className="text-muted-foreground mt-1 text-sm">{draft.location}</p>
                  ) : null}
                  {draft.participants ? (
                    <p className="text-muted-foreground mt-1 text-sm">{draft.participants}</p>
                  ) : null}
                </div>

                <Button
                  type="button"
                  size="lg"
                  className="h-14 w-full rounded-2xl text-base font-semibold"
                  disabled={saving}
                  onClick={() => void saveDraft()}
                >
                  <Check className="size-5" aria-hidden />
                  {saving ? t("saving") : t("reminders.saveCta")}
                </Button>

                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-12 rounded-2xl"
                    disabled={saving}
                    onClick={reviewInForm}
                  >
                    <Pencil className="size-4" aria-hidden />
                    {t("reminders.voiceEditDetails")}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-12 rounded-2xl"
                    disabled={saving}
                    onClick={openAndListen}
                  >
                    <Mic className="size-4" aria-hidden />
                    {t("reminders.voiceRetry")}
                  </Button>
                </div>
              </div>
            ) : null}

            {voice.status === "error" ? (
              <div className="space-y-3 rounded-3xl bg-destructive/10 p-5 text-center">
                <MicOff className="text-destructive mx-auto size-8" aria-hidden />
                <p className="text-destructive text-sm font-semibold">{t(voice.errorKey)}</p>
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-12 rounded-2xl"
                    onClick={openAndListen}
                  >
                    <Mic className="size-4" aria-hidden /> {t("reminders.voiceRetry")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-12 rounded-2xl"
                    onClick={reviewInForm}
                  >
                    {t("reminders.voiceTypeInstead")}
                  </Button>
                </div>
              </div>
            ) : null}

            {voice.status === "idle" ? (
              <Button
                type="button"
                size="lg"
                variant="secondary"
                className="h-14 w-full rounded-2xl text-base"
                onClick={openAndListen}
              >
                <Mic className="size-5" aria-hidden /> {t("reminders.voiceStart")}
              </Button>
            ) : null}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
