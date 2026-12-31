"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Mic, Send, Sparkles, Square, Volume2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { colors, radii, shadows, typography } from "@investiq/ui/tokens";
import { FLOATING_KUBER_VISIBILITY, type FloatingKuberVisibilityDetail } from "../../lib/floatingKuberEvents";
import { KUBER_CUE_GROUPS, kuberFallbackReply } from "@investiq/kuber";
import { investiqFieldStyle, investiqFilterChipStyle } from "../../lib/investiqUi";
import { streamChat } from "../../lib/kuberClient";
import { rebalanceHrefFromPrompt } from "../../lib/promptRouting";
import { joinTranscript } from "../../lib/speechInput";
import { useKuberVoice } from "../../lib/useKuberVoice";
import { useSpeechInput } from "../../lib/useSpeechInput";
import { useAuth } from "./auth/AuthProvider";

type ChatRow = {
  id: string;
  role: "kuber" | "user";
  content: string;
  /** The reply was prepared in advance, not written by the live model. */
  fallback?: boolean;
  /** The live model answered without the user's portfolio. */
  general?: boolean;
};

function getFirstName(fullName: string | null | undefined): string {
  const name = fullName?.trim();
  if (!name) return "there";
  return name.split(/\s+/)[0] ?? "there";
}

const panelTransition = {
  duration: 0.18,
  ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
};

/** Isolate portal layers above app chrome (Sidebar z-40). */
const Z_BACKDROP = 2147483640;
const Z_PANEL = 2147483641;
const Z_FAB = 2147483639;

function subscribeToClientMount() {
  return () => {};
}

function mountedOnClient() {
  return true;
}

function notMountedServer() {
  return false;
}

function excerptFromDom(): string {
  if (typeof document === "undefined") return "";
  const articleText =
    document.querySelector("article")?.textContent ||
    document.querySelector("main")?.textContent ||
    document.body?.innerText ||
    "";
  return articleText.replace(/\s+/g, " ").trim().slice(0, 360);
}

function toApiTurns(rows: ChatRow[]): { role: "user" | "assistant"; content: string }[] {
  return rows
    .filter((r) => r.role === "user" || r.role === "kuber")
    .map((r) => ({
      role: r.role === "user" ? ("user" as const) : ("assistant" as const),
      content: r.content,
    }))
    .slice(-12);
}


/** Tab past either end of the dialog wraps round. Focus that has left it comes back in. */
function keepTabInside(panel: HTMLElement, event: KeyboardEvent) {
  const items = [...panel.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), a[href]")];
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  const current = document.activeElement;
  const edge = event.shiftKey ? first : last;
  if (current === edge || !panel.contains(current)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

const HINT_MESSAGES = [
  "How's your portfolio today?",
  "Ask Kuber anything →",
  "See what changed today",
] as const;

export function FloatingKuber() {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [isOpen, setIsOpen] = useState(false);
  const mounted = useSyncExternalStore(subscribeToClientMount, mountedOnClient, notMountedServer);
  const [message, setMessage] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatRow[]>([]);
  const [isSending, setIsSending] = useState(false);
  const chatRef = useRef<ChatRow[]>([]);
  const chatScrollAnchorRef = useRef<HTMLDivElement | null>(null);
  const firstName = getFirstName(user?.user_metadata?.full_name);
  const { voiceEnabled, isSpeaking, speak: speakLine, stop: stopSpeakPlayback } = useKuberVoice();
  const typedBeforeSpeechRef = useRef("");
  const showHeard = useCallback((heard: string) => setMessage(joinTranscript(typedBeforeSpeechRef.current, heard)), []);
  const speech = useSpeechInput(showHeard);
  const { cancel: cancelSpeech } = speech;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);

  const overlayTransition = reduceMotion ? { duration: 0 } : panelTransition;

  const isHiddenRoute = useMemo(() => {
    const p = pathname.toLowerCase();
    if (p.startsWith("/kuber/preview")) return false;
    return p === "/kuber" || p.startsWith("/rebalance") || p === "/panic";
  }, [pathname]);

  /** Tell KuberOrb / other canvases to stop animating before the browser paints the overlay. */
  useLayoutEffect(() => {
    if (isHiddenRoute) return;
    window.dispatchEvent(
      new CustomEvent<FloatingKuberVisibilityDetail>(FLOATING_KUBER_VISIBILITY, { detail: { open: isOpen } })
    );
  }, [isOpen, isHiddenRoute]);

  useEffect(() => {
    if (!isHiddenRoute) return;
    window.dispatchEvent(
      new CustomEvent<FloatingKuberVisibilityDetail>(FLOATING_KUBER_VISIBILITY, { detail: { open: false } })
    );
  }, [isHiddenRoute]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  useEffect(() => {
    chatRef.current = chatMessages;
  }, [chatMessages]);

  useEffect(() => {
    chatScrollAnchorRef.current?.scrollIntoView({ block: "end" });
  }, [chatMessages]);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const customEvent = event as CustomEvent<{ prompt?: string }>;
      const prompt = customEvent.detail?.prompt ?? "";
      setIsOpen(true);
      setMessage(prompt);
    };

    window.addEventListener("investiq:open-kuber", onOpen as EventListener);
    return () => window.removeEventListener("investiq:open-kuber", onOpen as EventListener);
  }, []);

  /** `/home?ask=...` opens the panel with a question filled in. Used by the panic page, which has no widget. */
  useEffect(() => {
    const question = new URLSearchParams(window.location.search).get("ask");
    if (!question) return;
    // Not router.replace: Next drops it while the page is still loading.
    window.history.replaceState(null, "", pathname);
    window.dispatchEvent(new CustomEvent("investiq:open-kuber", { detail: { prompt: question.slice(0, 200) } }));
  }, [pathname]);

  useEffect(() => {
    if (isOpen) return;
    stopSpeakPlayback();
    cancelSpeech();
  }, [isOpen, stopSpeakPlayback, cancelSpeech]);

  /** Keyboard users start in the message box, stay inside the dialog, close with Escape, and land back on the button. */
  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) fabRef.current?.focus();
      wasOpenRef.current = false;
      return;
    }
    wasOpenRef.current = true;
    inputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
      if (event.key === "Tab" && panelRef.current) keepTabInside(panelRef.current, event);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const submitChat = useCallback(
    async (trimmedPrompt: string) => {
      const trimmed = trimmedPrompt.trim();
      if (!trimmed || isSending) return;
      cancelSpeech();

      const routed = rebalanceHrefFromPrompt(trimmed);
      if (routed) {
        const userRow: ChatRow = {
          id: `user-${Date.now()}`,
          role: "user",
          content: trimmed,
        };
        const assistantRow: ChatRow = {
          id: `route-${Date.now()}`,
          role: "kuber",
          content: "Let me open Rebalance, so you can see that with your own numbers.",
        };
        const nextThread = [...chatRef.current, userRow, assistantRow];
        chatRef.current = nextThread;
        setChatMessages(nextThread);
        setMessage("");
        // Leave the line on screen long enough to read, then close so the next page can scroll.
        window.setTimeout(() => {
          setIsOpen(false);
          router.push(routed);
        }, 900);
        return;
      }

      const userRow: ChatRow = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
      };
      const nextThread = [...chatRef.current, userRow];
      chatRef.current = nextThread;
      setChatMessages(nextThread);
      setMessage("");
      setIsSending(true);

      const replyId = `kuber-${Date.now()}`;
      const showReply = (content: string, fallback: boolean, general = false) => {
        const others = chatRef.current.filter((row) => row.id !== replyId);
        const updated: ChatRow[] = [...others, { id: replyId, role: "kuber", content, fallback, general }];
        chatRef.current = updated;
        setChatMessages(updated);
      };

      try {
        await streamChat(
          {
            messages: toApiTurns(nextThread),
            context: {
              title: document.title,
              url: window.location.href,
              excerpt: excerptFromDom(),
              classified: { badgeLabel: "In InvestIQ app" },
            },
          },
          (reply) => showReply(reply.text, reply.fallback, reply.portfolio === "none"),
        );
      } catch {
        showReply(kuberFallbackReply(trimmed), true);
      } finally {
        setIsSending(false);
      }
    },
    [isSending, router, cancelSpeech],
  );

  const showCueChips = !chatMessages.some((message) => message.role === "user");

  const [showHint, setShowHint] = useState(false);
  const [hintIdx, setHintIdx] = useState(0);

  useEffect(() => {
    let active = true;
    const timers: ReturnType<typeof setTimeout>[] = [];

    function schedule(delay: number, fn: () => void) {
      const t = setTimeout(() => {
        if (active) fn();
      }, delay);
      timers.push(t);
    }

    function cycle(idx: number) {
      setHintIdx(idx);
      setShowHint(true);
      schedule(2200, () => {
        setShowHint(false);
        schedule(2800, () => cycle((idx + 1) % HINT_MESSAGES.length));
      });
    }

    if (!isOpen && !isHiddenRoute) {
      schedule(3000, () => cycle(0));
    }

    return () => {
      active = false;
      for (const t of timers) clearTimeout(t);
    };
  }, [isOpen, isHiddenRoute]);

  const lastKuberReply = useMemo(() => {
    for (let i = chatMessages.length - 1; i >= 0; i--) {
      if (chatMessages[i]?.role === "kuber") return chatMessages[i]!.content;
    }
    return null;
  }, [chatMessages]);

  const sendFromComposer = () => {
    void submitChat(message);
  };

  if (isHiddenRoute) {
    return null;
  }

  const portalModal = mounted
    ? createPortal(
          <AnimatePresence>
            {isOpen ? (
              <>
                <motion.button
                  key="kuber-backdrop"
                  type="button"
                  tabIndex={-1}
                  aria-label="Close Kuber backdrop"
                  className="fixed inset-0 cursor-default bg-transparent"
                  style={{
                    backgroundColor: colors.overlay,
                    zIndex: Z_BACKDROP,
                    contain: "strict",
                  }}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
                  transition={overlayTransition}
                  onClick={() => setIsOpen(false)}
                />

                <motion.div
                  key="kuber-panel"
                  ref={panelRef}
                  className="fixed bottom-6 right-6 flex h-[520px] max-h-[calc(100vh-3rem)] w-[min(100vw-1.75rem,26rem)] flex-col overflow-hidden ring-2"
                  style={{
                    zIndex: Z_PANEL,
                    borderRadius: radii.xl,
                    background: `linear-gradient(165deg, ${colors.cardBg} 0%, color-mix(in srgb, ${colors.surfaceElevated} 55%, ${colors.background}) 100%)`,
                    boxShadow: shadows.popover,
                    borderColor: `${colors.accent}33`,
                  }}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="floating-kuber-title"
                  initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                  transition={overlayTransition}
                >
                  <div
                    className="flex items-center justify-between p-4"
                    style={{
                      background: `linear-gradient(90deg, ${colors.accent} 0%, color-mix(in srgb, ${colors.accent} 65%, ${colors.green}) 100%)`,
                      color: colors.onAccent,
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
                        style={{
                          fontFamily: typography.serif,
                          background: `radial-gradient(circle at 30% 25%, ${colors.onAccent}22, transparent 55%)`,
                          border: `1px solid ${colors.onAccent}44`,
                        }}
                      >
                        K
                      </div>
                      <div>
                        <div id="floating-kuber-title" className="text-lg leading-tight">
                          Kuber
                        </div>
                        <div className="flex items-center gap-1 text-[11px] opacity-90">
                          <Sparkles className="h-3 w-3 shrink-0" />
                          <span>Your money guide</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/18"
                      aria-label="Close Kuber"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 pt-4">
                      <div className="space-y-4">
                        {chatMessages.length === 0 ? (
                          <div
                            className="text-center text-sm"
                            style={{ fontFamily: typography.serif, color: colors.text }}
                          >
                            Hi {firstName}. What can I help with?
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {chatMessages.map((chat) => (
                              <div
                                key={chat.id}
                                className={`flex ${chat.role === "user" ? "justify-end" : "justify-start"}`}
                              >
                                <div className="max-w-[88%] min-w-0">
                                  <div
                                    className="rounded-2xl px-4 py-2.5 text-sm shadow-sm"
                                    style={{
                                      backgroundColor: chat.role === "user" ? colors.accent : colors.surface,
                                      color: chat.role === "user" ? colors.onAccent : colors.text,
                                      border: chat.role === "user" ? "none" : `1px solid ${colors.border}`,
                                    }}
                                  >
                                    {chat.content}
                                  </div>
                                  {chat.fallback || chat.general ? (
                                    <div className="mt-1 text-[11px]" style={{ color: colors.textMuted }}>
                                      {chat.fallback
                                        ? "Prepared answer. Live replies are unavailable right now."
                                        : "General answer. I could not load your portfolio just now."}
                                    </div>
                                  ) : null}
                                  {chat.role === "kuber" && voiceEnabled ? (
                                    <button
                                      type="button"
                                      className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-semibold border transition-colors hover:bg-white/[0.04]"
                                      style={{
                                        borderColor: colors.border,
                                        color: colors.accent,
                                      }}
                                      aria-label="Listen to this reply"
                                      disabled={isSending}
                                      onClick={() => void speakLine(chat.content)}
                                    >
                                      <Volume2 className="h-3.5 w-3.5" aria-hidden />
                                      Listen
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {showCueChips ? (
                          <div
                            className="border-t pt-4"
                            style={{ borderColor: colors.border }}
                          >
                            {KUBER_CUE_GROUPS.map((group) => (
                              <div key={group.label} className="mb-4 last:mb-0">
                                <div className="mb-2 text-xs uppercase tracking-wide" style={{ color: colors.textMuted }}>
                                  {group.label}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {group.chips.map((chip) => (
                                    <button
                                      key={chip}
                                      type="button"
                                      disabled={isSending}
                                      className="transition-transform hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                                      style={{
                                        ...investiqFilterChipStyle(false),
                                        fontSize: "12px",
                                        padding: "6px 12px",
                                        borderColor: colors.border,
                                      }}
                                      onClick={() => void submitChat(chip)}
                                    >
                                      {chip}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                        <div ref={chatScrollAnchorRef} className="h-px shrink-0" aria-hidden />
                      </div>
                    </div>
                  </div>

                  <div
                    className="shrink-0 border-t px-4 pb-4 pt-3"
                    style={{
                      borderColor: colors.border,
                      backgroundColor: colors.background,
                      boxShadow: "0 -8px 28px rgba(0, 0, 0, 0.22)",
                    }}
                  >
                    <div className="mb-2 flex items-center gap-2">
                      {speech.supported ? (
                        <button
                          type="button"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border disabled:cursor-not-allowed disabled:opacity-40"
                          style={{
                            backgroundColor: speech.listening ? colors.accent : colors.surface,
                            borderColor: colors.border,
                          }}
                          aria-label={speech.listening ? "Stop listening" : "Speak your question"}
                          aria-pressed={speech.listening}
                          title={speech.listening ? "Stop listening" : "Speak your question"}
                          disabled={isSending}
                          onClick={() => {
                            if (speech.listening) {
                              speech.stop();
                              return;
                            }
                            stopSpeakPlayback();
                            typedBeforeSpeechRef.current = message;
                            speech.start();
                          }}
                        >
                          <Mic className="h-4 w-4" style={{ color: speech.listening ? colors.onAccent : colors.accent }} />
                        </button>
                      ) : null}
                      {voiceEnabled ? (
                        <button
                          type="button"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border disabled:cursor-not-allowed disabled:opacity-40"
                          style={{
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                          }}
                          aria-label={isSpeaking ? "Stop reading aloud" : "Read the last reply aloud"}
                          title={isSpeaking ? "Stop reading aloud" : "Read the last reply aloud"}
                          disabled={!lastKuberReply || isSending}
                          onClick={() => {
                            if (isSpeaking) {
                              stopSpeakPlayback();
                              return;
                            }
                            if (lastKuberReply) void speakLine(lastKuberReply);
                          }}
                        >
                          {isSpeaking ? (
                            <Square className="h-4 w-4" style={{ color: colors.accent }} />
                          ) : (
                            <Volume2 className="h-4 w-4" style={{ color: colors.accent }} />
                          )}
                        </button>
                      ) : null}
                      <input
                        ref={inputRef}
                        type="text"
                        name="floating-kuber-message"
                        id="floating-kuber-message"
                        value={message}
                        onChange={(event) => {
                          cancelSpeech();
                          setMessage(event.target.value);
                        }}
                        aria-label="Your question for Kuber"
                        placeholder={speech.listening ? "Listening…" : "Ask Kuber…"}
                        className="flex-1 rounded-full outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-[var(--investiq-accent)]/40"
                        style={{
                          ...investiqFieldStyle(),
                          borderRadius: radii.pill,
                          flex: 1,
                          width: "auto",
                          minWidth: 0,
                        }}
                        disabled={isSending}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          e.preventDefault();
                          sendFromComposer();
                        }}
                      />
                      <button
                        type="button"
                        className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full shadow-md transition-transform hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
                        style={{ backgroundColor: colors.accent }}
                        aria-label="Send message"
                        disabled={isSending || !message.trim()}
                        onClick={() => sendFromComposer()}
                      >
                        {isSending ? (
                          <span className="text-sm font-bold" style={{ color: colors.onAccent }}>
                            …
                          </span>
                        ) : (
                          <Send className="h-4 w-4" style={{ color: colors.onAccent }} />
                        )}
                      </button>
                    </div>
                    <p
                      className={speech.error ? "mb-2 text-xs" : "sr-only"}
                      role="status"
                      style={{ color: colors.amber }}
                    >
                      {speech.error ?? (speech.listening ? "Listening" : "")}
                    </p>
                    <Link
                      href="/Kuber"
                      onClick={() => setIsOpen(false)}
                      className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                      style={{ color: colors.accent }}
                    >
                      Find new investments with Kuber →
                    </Link>
                  </div>
                </motion.div>
              </>
            ) : null}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      {!isOpen ? (
        <div
          className="fixed bottom-6 right-6"
          style={{ zIndex: Z_FAB, width: "3.65rem", height: "3.65rem" }}
        >
          {reduceMotion ? null : (
            <>
              {/* Pulse ring 1 */}
              <motion.div
                className="absolute inset-0 rounded-full"
                style={{ border: `2px solid ${colors.accent}`, pointerEvents: "none" }}
                animate={{ scale: [1, 1.88], opacity: [0.55, 0] }}
                transition={{ duration: 0.85, repeat: Number.POSITIVE_INFINITY, repeatDelay: 2.15, ease: "easeOut" }}
              />
              {/* Pulse ring 2 — offset for double-ping feel */}
              <motion.div
                className="absolute inset-0 rounded-full"
                style={{ border: `2px solid ${colors.accent}`, pointerEvents: "none" }}
                animate={{ scale: [1, 1.88], opacity: [0.4, 0] }}
                transition={{ duration: 0.85, repeat: Number.POSITIVE_INFINITY, repeatDelay: 2.15, ease: "easeOut", delay: 0.3 }}
              />
            </>
          )}

          {/* FAB button */}
          <button
            ref={fabRef}
            type="button"
            onClick={() => setIsOpen(true)}
            className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-full ring-[3px] transition-[filter] duration-200 hover:brightness-110 active:scale-[0.97]"
            aria-label="Open Kuber assistant"
            style={{
              background: `linear-gradient(145deg, ${colors.accent} 12%, ${colors.green} 130%)`,
              color: colors.onAccent,
              boxShadow: shadows.floatingButton,
              borderColor: `${colors.onAccent}55`,
            }}
          >
            <span className="select-none text-2xl" style={{ fontFamily: typography.serif }}>
              K
            </span>
          </button>

          {/* Peek hint tooltip */}
          <AnimatePresence>
            {showHint ? (
              <motion.div
                className="absolute right-full top-1/2 mr-3 -translate-y-1/2 rounded-xl px-4 py-2.5 text-sm"
                style={{
                  background: colors.cardBg,
                  border: `1px solid ${colors.accent}50`,
                  color: colors.text,
                  pointerEvents: "none",
                  whiteSpace: "nowrap",
                  boxShadow: `0 8px 28px rgba(0,0,0,0.45), 0 0 0 1px ${colors.accent}10`,
                  fontFamily: typography.sans,
                }}
                initial={{ opacity: 0, x: 8, scale: 0.92 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 4, scale: 0.95 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
              >
                {HINT_MESSAGES[hintIdx]}
                {/* Arrow pointing right toward button */}
                <div
                  className="absolute top-1/2 -translate-y-1/2"
                  style={{
                    right: "-6px",
                    width: 0,
                    height: 0,
                    borderTop: "6px solid transparent",
                    borderBottom: "6px solid transparent",
                    borderLeft: `6px solid ${colors.accent}50`,
                  }}
                />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      {portalModal}
    </>
  );
}
