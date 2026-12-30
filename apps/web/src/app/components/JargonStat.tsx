"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Info, Square, Volume2 } from "lucide-react";
import { colors, radii } from "@investiq/ui/tokens";
import { GLOSSARY, type GlossaryTerm } from "../../lib/glossary";
import { streamJargon } from "../../lib/kuberClient";
import { useKuberVoice } from "../../lib/useKuberVoice";

interface JargonStatProps {
  term: GlossaryTerm;
  value: string;
  /** What the term is about, for example "Apple Inc. (AAPL)". */
  subject: string;
}

/** One figure with an (i) button that explains the term. */
export function JargonStat({ term, value, subject }: JargonStatProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="rounded-lg border p-4" style={{ borderColor: colors.border }}>
      <div className="mb-1 flex items-center justify-between text-sm" style={{ color: colors.textMuted }}>
        <span>{term}</span>
        <button
          type="button"
          className="-m-2 rounded-full p-2"
          aria-label={`What does ${term} mean?`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
          style={{ color: colors.accent }}
        >
          <Info className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div style={{ color: colors.text }}>{value}</div>
      <div id={panelId}>{open ? <Explanation term={term} subject={subject} /> : null}</div>
    </div>
  );
}

/** Shows our own definition at once, then Kuber's words if the live model answers. */
function Explanation({ term, subject }: { term: GlossaryTerm; subject: string }) {
  const [live, setLive] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const { voiceEnabled, isSpeaking, speak, stop } = useKuberVoice();
  const text = live ?? GLOSSARY[term];

  useEffect(() => {
    const abort = new AbortController();
    streamJargon(
      `${term} for ${subject}`,
      (reply) => {
        if (abort.signal.aborted) return;
        setLive(reply.fallback ? null : reply.text || null);
        setUnavailable(reply.fallback);
      },
      abort.signal,
    ).catch(() => {
      if (abort.signal.aborted) return;
      setLive(null);
      setUnavailable(true);
    });
    return () => abort.abort();
  }, [term, subject]);

  return (
    <div className="mt-3 p-3 text-sm" style={{ borderRadius: radii.sm, backgroundColor: colors.surfaceElevated }}>
      <p aria-live="polite" style={{ color: colors.text }}>
        {text}
      </p>
      {unavailable ? (
        <p className="mt-1 text-xs" style={{ color: colors.textMuted }}>
          From our glossary. Live replies are unavailable right now.
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold" style={{ color: colors.accent }}>
        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent("investiq:open-kuber", { detail: { prompt: `Explain ${term} for ${subject}` } }),
            )
          }
        >
          Ask Kuber more
        </button>
        {voiceEnabled ? (
          <button type="button" className="inline-flex items-center gap-1" onClick={() => (isSpeaking ? stop() : void speak(text))}>
            {isSpeaking ? <Square className="h-3.5 w-3.5" aria-hidden /> : <Volume2 className="h-3.5 w-3.5" aria-hidden />}
            {isSpeaking ? "Stop" : "Listen"}
          </button>
        ) : null}
        <Link href="/help#glossary" className="hover:underline">
          See full glossary →
        </Link>
      </div>
    </div>
  );
}
