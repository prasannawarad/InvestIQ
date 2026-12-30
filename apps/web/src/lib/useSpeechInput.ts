"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { findRecognition, startSpeech, type SpeechSession } from "./speechInput";

const neverChanges = () => () => {};

export function useSpeechInput(onText: (heard: string) => void) {
  const supported = useSyncExternalStore(neverChanges, () => findRecognition() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<SpeechSession | null>(null);

  const cancel = useCallback(() => {
    sessionRef.current?.cancel();
    sessionRef.current = null;
    setError(null);
  }, []);

  useEffect(() => cancel, [cancel]);

  const start = useCallback(() => {
    const Recognition = findRecognition();
    if (!Recognition) return;
    cancel();
    setListening(true);
    sessionRef.current = startSpeech(Recognition, {
      onText,
      onError: setError,
      onEnd: () => setListening(false),
    });
  }, [cancel, onText]);

  const stop = useCallback(() => sessionRef.current?.stop(), []);

  return { supported, listening, error, start, stop, cancel };
}
