"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "../app/components/auth/AuthProvider";
import { getVoiceEnabled, PREFERENCES_CHANGED } from "./dataStore";

type UseKuberVoiceOptions = {
  endpoint?: string;
  maxChars?: number;
  timeoutMs?: number;
  failureDescription?: string;
};

const DEFAULT_FAILURE_DESCRIPTION =
  "Kuber's voice is not available right now. You can still read the reply.";

/** The "Let Kuber speak out loud" setting. Listen buttons are hidden while it is off. */
function useVoiceSetting(): boolean {
  const { user } = useAuth();
  const userId = user?.id;
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const read = () => {
      getVoiceEnabled(userId).then(
        (next) => active && setEnabled(next),
        () => {
          // Keep the last known value. Not being able to read the setting should not break the page.
        },
      );
    };
    read();
    window.addEventListener(PREFERENCES_CHANGED, read);
    return () => {
      active = false;
      window.removeEventListener(PREFERENCES_CHANGED, read);
    };
  }, [userId]);

  return enabled;
}

export function useKuberVoice(options: UseKuberVoiceOptions = {}) {
  const {
    endpoint = "/api/kuber/speak",
    maxChars = 4_800,
    timeoutMs = 30_000,
    failureDescription = DEFAULT_FAILURE_DESCRIPTION,
  } = options;

  const voiceEnabled = useVoiceSetting();
  const teardownRef = useRef<(() => void) | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const stop = useCallback(() => {
    window.speechSynthesis?.cancel();
    teardownRef.current?.();
    teardownRef.current = null;
    setIsSpeaking(false);
  }, []);

  useEffect(() => stop, [stop]);

  const speak = useCallback(
    async (spokenText: string) => {
      if (typeof window === "undefined" || !voiceEnabled) return;
      stop();
      const clipped = spokenText.trim().slice(0, maxChars);
      if (!clipped) return;

      try {
        const abort =
          typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
            ? AbortSignal.timeout(timeoutMs)
            : undefined;
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          ...(abort ? { signal: abort } : {}),
          body: JSON.stringify({ text: clipped }),
        });

        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { message?: string } | null;
          throw new Error(body?.message || failureDescription);
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio();
        audio.src = url;
        const teardown = () => {
          audio.pause();
          URL.revokeObjectURL(url);
          if (teardownRef.current === teardown) teardownRef.current = null;
          setIsSpeaking(false);
        };

        audio.onended = teardown;
        audio.onerror = teardown;
        teardownRef.current = teardown;
        setIsSpeaking(true);
        await audio.play().catch((error) => {
          teardown();
          throw error;
        });
      } catch (error) {
        setIsSpeaking(false);
        const message =
          error instanceof Error && error.message.trim()
            ? error.message.trim()
            : failureDescription;
        toast.error("Could not play this aloud.", {
          description: message.length > 220 ? failureDescription : message,
        });
      }
    },
    [endpoint, failureDescription, maxChars, stop, timeoutMs, voiceEnabled],
  );

  return { voiceEnabled, isSpeaking, speak, stop };
}
