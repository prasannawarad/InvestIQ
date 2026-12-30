"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { colors, radii } from "@investiq/ui/tokens";
import { investiqFilterChipStyle } from "../../lib/investiqUi";

type Demo = {
  tab: string;
  address: string;
  caption: string;
  page: ReactNode;
  /** The Kuber panel, or null where the extension stays off. */
  chat: Array<{ from: "user" | "kuber"; text: string }> | null;
};

const demos: Demo[] = [
  {
    tab: "Apple.com Demo",
    address: "apple.com",
    caption: "On a company's site, Kuber can tie what you see to what you own.",
    page: <ProductPage />,
    chat: [
      { from: "user", text: "What's the takeaway for my money?" },
      {
        from: "kuber",
        text: "You own about $350 of Apple, which is 7% of your portfolio. A new product alone is not a reason to buy more or sell.",
      },
    ],
  },
  {
    tab: "CNBC Article Demo",
    address: "cnbc.com",
    caption: "On a news story, Kuber explains what it means in plain words.",
    page: <ArticlePage />,
    chat: [
      { from: "user", text: "Should I worry about the news?" },
      {
        from: "kuber",
        text: "Steady interest rates are usually calm news for bonds, and bonds are 25% of your portfolio. You do not need to do anything.",
      },
    ],
  },
  {
    tab: "Gmail Demo",
    address: "mail.google.com",
    caption: "In your inbox, Kuber stays off. The extension switches itself off on Gmail and does not read your email.",
    page: <InboxPage />,
    chat: null,
  },
];

export function DemoTabs() {
  const [active, setActive] = useState(0);
  const demo = demos[active];

  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = (active + step + demos.length) % demos.length;
    setActive(next);
    document.getElementById(`extension-tab-${next}`)?.focus();
  }

  return (
    <>
      <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Extension demos" onKeyDown={onKeyDown}>
        {demos.map(({ tab }, index) => (
          <button
            key={tab}
            id={`extension-tab-${index}`}
            type="button"
            role="tab"
            aria-selected={index === active}
            aria-controls="extension-demo"
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            style={investiqFilterChipStyle(index === active)}
          >
            {tab}
          </button>
        ))}
      </div>

      <div id="extension-demo" role="tabpanel" aria-labelledby={`extension-tab-${active}`} className="mt-6">
        <p className="mb-4 text-sm" style={{ color: colors.textMuted }}>
          {demo.caption}
        </p>
        <div className="grid gap-6 lg:grid-cols-2">
          <Browser address={demo.address} label={demo.chat ? "The page with Kuber's button" : "Your inbox, with no Kuber button"}>
            {demo.page}
            {demo.chat ? <KuberButton /> : null}
          </Browser>
          {demo.chat ? (
            <Browser address={demo.address} label="The same page with Kuber open">
              {demo.page}
              <KuberPanel chat={demo.chat} />
            </Browser>
          ) : null}
        </div>
        <p className="mt-3 text-xs" style={{ color: colors.textMuted }}>
          Drawings, not screenshots.{demo.chat ? " The replies are examples based on the demo portfolio." : ""}
        </p>
      </div>
    </>
  );
}

function Browser({ address, label, children }: { address: string; label: string; children: ReactNode }) {
  return (
    <figure className="min-w-0">
      <div
        className="overflow-hidden"
        style={{ borderRadius: radii.lg, border: `1px solid ${colors.border}`, backgroundColor: colors.cardBg }}
      >
        <div
          className="flex items-center gap-2 border-b px-4 py-3"
          style={{ borderColor: colors.border, backgroundColor: colors.surfaceElevated }}
        >
          {[0, 1, 2].map((dot) => (
            <span key={dot} className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors.border }} />
          ))}
          <span className="ml-2 rounded px-2 py-0.5 text-xs" style={{ color: colors.textMuted, backgroundColor: colors.cardBg }}>
            {address}
          </span>
        </div>
        <div className="relative h-[360px] p-6">{children}</div>
      </div>
      <figcaption className="mt-2 text-xs" style={{ color: colors.textMuted }}>
        {label}
      </figcaption>
    </figure>
  );
}

/** Grey bar that stands in for text or a picture. */
function Block({ className }: { className: string }) {
  return <div aria-hidden className={`rounded ${className}`} style={{ backgroundColor: colors.border }} />;
}

function ProductPage() {
  return (
    <div className="flex flex-col items-center gap-4 pt-4">
      <p className="text-lg" style={{ color: colors.text }}>
        A new phone
      </p>
      <Block className="h-3 w-40" />
      <Block className="h-44 w-24 !rounded-2xl" />
    </div>
  );
}

function ArticlePage() {
  return (
    <div className="space-y-4">
      <p className="text-xs uppercase tracking-wide" style={{ color: colors.textMuted }}>
        Economy
      </p>
      <p className="text-xl leading-snug" style={{ color: colors.text }}>
        Example story: interest rates stay the same
      </p>
      <Block className="h-24 w-full" />
      <Block className="h-3 w-full" />
      <Block className="h-3 w-11/12" />
      <Block className="h-3 w-4/5" />
    </div>
  );
}

function InboxPage() {
  return (
    <div className="space-y-3">
      <p className="text-sm" style={{ color: colors.text }}>
        Inbox
      </p>
      {["w-2/3", "w-1/2", "w-3/4", "w-3/5", "w-1/2"].map((width, row) => (
        <div key={row} className="flex items-center gap-3 border-b pb-3" style={{ borderColor: colors.border }}>
          <Block className="h-7 w-7 shrink-0 !rounded-full" />
          <Block className={`h-3 ${width}`} />
        </div>
      ))}
    </div>
  );
}

function KuberButton() {
  return (
    <div
      aria-hidden
      className="absolute bottom-5 right-5 flex h-12 w-12 items-center justify-center rounded-full text-lg"
      style={{ backgroundColor: colors.accent, color: colors.onAccent }}
    >
      K
    </div>
  );
}

function KuberPanel({ chat }: { chat: NonNullable<Demo["chat"]> }) {
  return (
    <div
      className="absolute bottom-4 right-4 w-[min(290px,calc(100%-2rem))] overflow-hidden"
      style={{ borderRadius: radii.lg, border: `1px solid ${colors.accent}`, backgroundColor: colors.background }}
    >
      <div className="px-4 py-2.5 text-sm font-semibold" style={{ backgroundColor: colors.accent, color: colors.onAccent }}>
        Kuber
      </div>
      <div className="space-y-2.5 p-3 text-sm">
        {chat.map((row) => (
          <div key={row.text} className={`flex ${row.from === "user" ? "justify-end" : "justify-start"}`}>
            <p
              className="max-w-[90%] rounded-2xl px-3 py-2"
              style={
                row.from === "user"
                  ? { backgroundColor: colors.accent, color: colors.onAccent }
                  : { backgroundColor: colors.surface, color: colors.text, border: `1px solid ${colors.border}` }
              }
            >
              {row.text}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
