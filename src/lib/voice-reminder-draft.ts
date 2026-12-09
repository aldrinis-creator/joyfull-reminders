import type { ParsedReminder } from "@/lib/voice-reminder.schemas";

let pendingDraft: ParsedReminder | null = null;

export function setPendingVoiceReminder(draft: ParsedReminder) {
  pendingDraft = draft;
}

export function consumePendingVoiceReminder(): ParsedReminder | null {
  const next = pendingDraft;
  pendingDraft = null;
  return next;
}
