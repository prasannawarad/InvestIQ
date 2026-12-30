/** Speech to text with the browser's Web Speech API. The text goes into the message box; nothing is sent. */

type SpeechResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };

export interface BrowserRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type RecognitionConstructor = new () => BrowserRecognition;

/** Not in TypeScript's DOM types. Chrome, Edge and Safari have it with a prefix; Firefox does not have it. */
export function findRecognition(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as Record<string, RecognitionConstructor | undefined>;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Your microphone is blocked for this site. Allow it in your browser settings, or type your question.",
  "service-not-allowed": "Speech input is turned off in this browser. You can type your question.",
  "audio-capture": "No microphone was found. You can type your question.",
  "no-speech": "I did not hear anything. Try again, or type your question.",
  network: "Speech input could not connect. You can type your question.",
};

export function speechErrorMessage(code: string): string | null {
  if (code === "aborted") return null;
  return ERRORS[code] ?? "Speech input stopped working. You can type your question.";
}

/** Adds what was heard after anything already typed. */
export function joinTranscript(typed: string, heard: string): string {
  return [typed.trim(), heard.trim()].filter(Boolean).join(" ");
}

export interface SpeechHandlers {
  onText(heard: string): void;
  onError(message: string): void;
  onEnd(): void;
}

export interface SpeechSession {
  /** Stop listening, but keep the last words. */
  stop(): void;
  /** Stop and ignore anything that still arrives. */
  cancel(): void;
}

export function startSpeech(Recognition: RecognitionConstructor, handlers: SpeechHandlers): SpeechSession {
  const recognition = new Recognition();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    handlers.onEnd();
  };

  recognition.lang = "en-US";
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.onresult = ({ results }) => {
    if (!done) handlers.onText(Array.from(results, (result) => result[0]?.transcript.trim() ?? "").join(" ").trim());
  };
  recognition.onerror = ({ error }) => {
    const message = speechErrorMessage(error);
    if (!done && message) handlers.onError(message);
  };
  recognition.onend = finish;

  try {
    recognition.start();
  } catch {
    handlers.onError(speechErrorMessage("unknown")!);
    finish();
  }

  return {
    stop: () => recognition.stop(),
    cancel: () => {
      finish();
      recognition.abort();
    },
  };
}
