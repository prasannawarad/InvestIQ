import type { CSSProperties } from "react";
import { useEffect, useState } from "react";
import { colors, radii, typography } from "@investiq/ui/tokens";
import { checkAppStatus, STATUS_TEXT, type AppStatus } from "./lib/status";
import { getVoiceEnabled, setVoiceEnabled } from "./lib/storage";

const APP_URL = process.env.PLASMO_PUBLIC_APP_URL || "http://localhost:3000";

type PageState = { kind: "checking" } | { kind: "ready"; tabId: number; hostname: string } | { kind: "unavailable" };

/** Finds out whether Kuber is running on the tab the popup was opened over. */
async function readPageState(): Promise<PageState> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return { kind: "unavailable" };
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "investiq:ping" });
    return { kind: "ready", tabId: tab.id, hostname: new URL(tab.url).hostname };
  } catch {
    return { kind: "unavailable" };
  }
}

export default function Popup() {
  const [status, setStatus] = useState<AppStatus>("checking");
  const [page, setPage] = useState<PageState>({ kind: "checking" });
  const [voice, setVoice] = useState(true);

  useEffect(() => {
    void checkAppStatus(APP_URL).then(setStatus);
    void readPageState().then(setPage);
    void getVoiceEnabled().then(setVoice);
  }, []);

  function send(action: "openPanel" | "showBubble" | "hideBubble") {
    if (page.kind !== "ready") return;
    void chrome.tabs
      .sendMessage(page.tabId, { type: "INVESTIQ_HOST_COMMAND", hostname: page.hostname, action })
      .catch(() => undefined)
      .finally(() => window.close());
  }

  function toggleVoice() {
    setVoice(!voice);
    void setVoiceEnabled(!voice);
  }

  const { title, detail } = STATUS_TEXT[status];
  const connected = status === "demo" || status === "signedIn";
  const ready = page.kind === "ready";

  return (
    <div style={styles.root}>
      <style>{`body{margin:0;background:${colors.background}} button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid ${colors.accent};outline-offset:2px} button:disabled{opacity:.45;cursor:not-allowed}`}</style>
      <h1 style={styles.title}>InvestIQ</h1>

      <section style={styles.card} aria-live="polite">
        <div style={styles.statusRow}>
          <span
            aria-hidden
            style={{ ...styles.dot, backgroundColor: connected ? colors.green : status === "checking" ? colors.textMuted : colors.amber }}
          />
          {title}
        </div>
        <p style={styles.muted}>{detail}</p>
      </section>

      <label style={{ ...styles.card, ...styles.voiceRow }}>
        <span>Let Kuber speak out loud</span>
        <input type="checkbox" checked={voice} onChange={toggleVoice} style={{ width: 18, height: 18, accentColor: colors.accent }} />
      </label>

      <button type="button" style={styles.secondary} disabled={!ready} onClick={() => send("openPanel")}>
        Ask Kuber about this page
      </button>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" style={styles.secondary} disabled={!ready} onClick={() => send("showBubble")}>
          Show on this site
        </button>
        <button type="button" style={styles.secondary} disabled={!ready} onClick={() => send("hideBubble")}>
          Hide on this site
        </button>
      </div>
      {page.kind === "unavailable" ? (
        <p style={{ ...styles.muted, marginBottom: 12 }}>
          Kuber is not running on this page. Try a news article, or reload the page if you just installed InvestIQ.
        </p>
      ) : null}

      <a href={`${APP_URL}/home`} target="_blank" rel="noreferrer" style={styles.primary}>
        Open full app
      </a>
    </div>
  );
}

const button: CSSProperties = {
  boxSizing: "border-box",
  width: "100%",
  padding: "10px 12px",
  marginBottom: 8,
  borderRadius: radii.md,
  fontSize: 13,
  fontWeight: 600,
  fontFamily: "inherit",
  cursor: "pointer",
};

const styles = {
  root: {
    width: 320,
    boxSizing: "border-box",
    padding: 16,
    backgroundColor: colors.background,
    color: colors.text,
    fontFamily: typography.sans,
    fontSize: 13,
  },
  title: { margin: "0 0 12px", fontSize: 22, fontWeight: 400, fontFamily: typography.serif },
  card: {
    padding: 12,
    marginBottom: 12,
    borderRadius: radii.md,
    border: `1px solid ${colors.border}`,
    backgroundColor: colors.surface,
  },
  statusRow: { display: "flex", alignItems: "center", gap: 8, fontWeight: 600 },
  dot: { width: 8, height: 8, borderRadius: "50%" },
  muted: { margin: "6px 0 0", color: colors.textMuted, fontSize: 12, lineHeight: 1.45 },
  voiceRow: { display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" },
  secondary: { ...button, backgroundColor: colors.surfaceElevated, border: `1px solid ${colors.border}`, color: colors.text },
  primary: {
    ...button,
    display: "block",
    marginTop: 4,
    marginBottom: 0,
    textAlign: "center",
    textDecoration: "none",
    backgroundColor: colors.accent,
    color: colors.onAccent,
  },
} satisfies Record<string, CSSProperties>;
