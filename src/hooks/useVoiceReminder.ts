import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useLanguage } from "@/hooks/useLanguage";
import {
  blobToBase64,
  createMediaRecorder,
  isMediaRecorderSupported,
  pickAudioMimeType,
} from "@/lib/audio-recording";
import { transcribeSpeech } from "@/lib/voice.functions";
import { parseVoiceReminder } from "@/lib/voice-reminder.functions";
import type { ParsedReminder } from "@/lib/voice-reminder.schemas";

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

export type VoiceReminderStatus = "idle" | "listening" | "processing" | "done" | "error";

const SILENCE_MS = 2200;
const NO_SPEECH_MS = 9000;
const MAX_TURN_MS = 30000;

function getRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useVoiceReminder({
  onParsed,
}: {
  onParsed: (parsed: ParsedReminder) => void;
}) {
  const { language } = useLanguage();
  const parse = useServerFn(parseVoiceReminder);
  const transcribe = useServerFn(transcribeSpeech);

  const [status, setStatus] = useState<VoiceReminderStatus>("idle");
  const [heard, setHeard] = useState("");
  const [errorKey, setErrorKey] = useState("reminders.voiceError");

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const manualStopRef = useRef(false);
  const cancelledRef = useRef(false);
  const preferSpeechRef = useRef(false);
  const onParsedRef = useRef(onParsed);
  onParsedRef.current = onParsed;

  const stopActiveRecorder = useCallback(() => {
    if (meterTimerRef.current) {
      clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    try {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
    } catch {
      // Recorder may already be inactive.
    }
  }, []);

  const cleanupResources = useCallback(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopActiveRecorder();
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
  }, [stopActiveRecorder]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      cleanupResources();
    };
  }, [cleanupResources]);

  const handleTranscript = useCallback(
    async (transcript: string) => {
      if (cancelledRef.current) return;
      setHeard(transcript);
      if (!transcript.trim()) {
        setErrorKey("reminders.voiceNothing");
        setStatus("error");
        return;
      }
      setStatus("processing");
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const localNow = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
        now.getHours(),
      )}:${pad(now.getMinutes())}`;

      try {
        const result = await parse({ data: { transcript, localNow, language } });
        if (cancelledRef.current) return;
        if (!result.ok) {
          setErrorKey(result.reason === "unclear" ? "reminders.voiceNothing" : "reminders.voiceError");
          setStatus("error");
          return;
        }
        onParsedRef.current(result.reminder);
        setStatus("done");
      } catch {
        if (cancelledRef.current) return;
        setErrorKey("reminders.voiceError");
        setStatus("error");
      }
    },
    [language, parse],
  );

  const startSpeechRecognition = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return false;
    cancelledRef.current = false;
    const recognition = new Ctor();
    recognitionRef.current = recognition;
    recognition.lang = language === "hi" ? "hi-IN" : "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    let captured = "";
    recognition.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const alt = event.results[i]?.[0];
        if (alt) parts.push(alt.transcript);
      }
      captured = parts.join(" ").trim();
    };
    recognition.onerror = (event) => {
      const code = event.error ?? "";
      setErrorKey(
        code === "not-allowed" || code === "service-not-allowed"
          ? "reminders.voiceDenied"
          : code === "no-speech"
            ? "reminders.voiceNothing"
            : "reminders.voiceError",
      );
      setStatus("error");
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setStatus((prev) => {
        if (prev !== "listening") return prev;
        void handleTranscript(captured);
        return "processing";
      });
    };

    setHeard("");
    setStatus("listening");
    try {
      recognition.start();
      return true;
    } catch {
      setErrorKey("reminders.voiceError");
      setStatus("error");
      return false;
    }
  }, [handleTranscript, language]);

  const processAudioBlob = useCallback(
    async (blob: Blob, hasSpeech: boolean) => {
      if (cancelledRef.current) return;
      if (!hasSpeech || blob.size < 1500) {
        setErrorKey("reminders.voiceNothing");
        setStatus("error");
        return;
      }

      setStatus("processing");
      try {
        const audioBase64 = await blobToBase64(blob);
        const result = await transcribe({
          data: { audioBase64, mimeType: blob.type || "audio/webm", language },
        });
        if (cancelledRef.current) return;
        if (!result.ok) {
          if (result.reason === "not_configured" && getRecognitionCtor()) {
            preferSpeechRef.current = true;
          }
          setErrorKey(result.reason === "empty" ? "reminders.voiceNothing" : "reminders.voiceError");
          setStatus("error");
          return;
        }
        await handleTranscript(result.text);
      } catch {
        if (cancelledRef.current) return;
        setErrorKey("reminders.voiceError");
        setStatus("error");
      }
    },
    [handleTranscript, language, transcribe],
  );

  const startMediaRecorder = useCallback(async () => {
    manualStopRef.current = false;
    cancelledRef.current = false;
    setHeard("");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      if (cancelledRef.current) return;
      setErrorKey("reminders.voiceDenied");
      setStatus("error");
      return;
    }

    if (cancelledRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    streamRef.current = stream;
    const mimeType = pickAudioMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = createMediaRecorder(stream, mimeType);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setErrorKey("reminders.voiceError");
      setStatus("error");
      return;
    }

    recorderRef.current = recorder;
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    let heardSpeech = false;
    try {
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);

      let lastLoudAt = Date.now();
      const startedAt = Date.now();

      meterTimerRef.current = setInterval(() => {
        analyser.getFloatTimeDomainData(buffer);
        let sum = 0;
        for (const sample of buffer) sum += sample * sample;
        const rms = Math.sqrt(sum / buffer.length);
        const now = Date.now();
        if (rms > 0.02) {
          heardSpeech = true;
          lastLoudAt = now;
        }
        const quietFor = now - lastLoudAt;
        if (heardSpeech && quietFor > SILENCE_MS) stopActiveRecorder();
        else if (!heardSpeech && now - startedAt > NO_SPEECH_MS) stopActiveRecorder();
        else if (now - startedAt > MAX_TURN_MS) stopActiveRecorder();
      }, 150);
    } catch {
      // If AudioContext cannot be created, user can still stop manually.
    }

    recorder.onstop = () => {
      if (meterTimerRef.current) {
        clearInterval(meterTimerRef.current);
        meterTimerRef.current = null;
      }
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      void audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      recorderRef.current = null;

      if (cancelledRef.current) return;
      const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
      void processAudioBlob(blob, heardSpeech || manualStopRef.current);
    };

    setStatus("listening");
    recorder.start();
  }, [processAudioBlob, stopActiveRecorder]);

  const start = useCallback(() => {
    cleanupResources();
    if (isMediaRecorderSupported() && !preferSpeechRef.current) {
      void startMediaRecorder();
      return;
    }
    if (getRecognitionCtor()) {
      startSpeechRecognition();
      return;
    }
    if (isMediaRecorderSupported()) {
      void startMediaRecorder();
      return;
    }
    setErrorKey("reminders.voiceDenied");
    setStatus("error");
  }, [cleanupResources, startMediaRecorder, startSpeechRecognition]);

  const stop = useCallback(() => {
    manualStopRef.current = true;
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }
    stopActiveRecorder();
  }, [stopActiveRecorder]);

  const reset = useCallback(() => {
    cancelledRef.current = true;
    cleanupResources();
    setHeard("");
    setErrorKey("reminders.voiceError");
    setStatus("idle");
  }, [cleanupResources]);

  return {
    status,
    heard,
    errorKey,
    start,
    stop,
    reset,
  };
}
