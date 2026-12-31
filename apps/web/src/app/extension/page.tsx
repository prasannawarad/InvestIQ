import Link from "next/link";
import { colors, typography } from "@investiq/ui/tokens";
import { findExtensionBuild } from "../../lib/extensionBuild";
import { investiqButtonStyle, investiqCardStyle, investiqOutlineCtaStyle } from "../../lib/investiqUi";
import { DemoTabs } from "./DemoTabs";

/** Checked on each visit, so the button only appears when there is something to download. */
export const dynamic = "force-dynamic";

export default async function ExtensionPage() {
  const canDownload = (await findExtensionBuild()) !== null;

  const steps = [
    canDownload ? "Download the zip file and unzip it." : "Get the project from GitHub and build the extension on your computer.",
    <>
      Open <Code>chrome://extensions</Code> in Chrome and turn on Developer mode.
    </>,
    canDownload ? (
      "Choose Load unpacked and pick the unzipped folder."
    ) : (
      <>
        Choose Load unpacked and pick <Code>apps/extension/build/chrome-mv3-prod</Code>.
      </>
    ),
    "Reload any page that was already open. Kuber's button appears at the bottom right.",
  ];

  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <div className="mx-auto max-w-[1120px]">
        <Link href="/home" className="text-sm hover:underline" style={{ color: colors.textMuted }}>
          ← Back to Home
        </Link>

        <h1
          className="mt-6 text-5xl tracking-tight sm:text-6xl"
          style={{ color: colors.text, fontFamily: typography.serif, lineHeight: 1.05 }}
        >
          Chrome Extension
        </h1>
        <p className="mt-4 max-w-2xl text-lg" style={{ color: colors.textMuted, lineHeight: 1.5 }}>
          Kuber follows you across the web to answer money questions in context.
        </p>

        <DemoTabs />

        <section className="mt-10 p-6" style={investiqCardStyle()}>
          <h2 className="text-2xl" style={{ color: colors.text, fontFamily: typography.serif }}>
            Install for Chrome
          </h2>
          <p className="mt-2 max-w-2xl text-sm" style={{ color: colors.textMuted }}>
            The extension is not in the Chrome Web Store. You install it by hand, and Chrome will say it comes from
            outside the store.
          </p>
          <ol className="mt-4 max-w-2xl list-decimal space-y-2 pl-5 text-sm" style={{ color: colors.text }}>
            {steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
          {canDownload ? null : (
            <pre
              className="mt-4 overflow-x-auto rounded-lg p-4 text-xs"
              style={{ backgroundColor: colors.inputBg, color: colors.text, border: `1px solid ${colors.border}` }}
            >
              {"pnpm install\npnpm build:extension"}
            </pre>
          )}
          <p className="mt-4 max-w-2xl text-sm" style={{ color: colors.textMuted }}>
            The extension asks to run on every site, so Kuber can appear wherever you read. When you ask a question, it
            sends InvestIQ the page title, address and a short part of the text. It stays off Gmail and InvestIQ itself.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {canDownload ? (
              <a href="/api/extension/download" download style={{ ...investiqButtonStyle("primary"), textDecoration: "none" }}>
                Download the extension
              </a>
            ) : (
              <a
                href="https://github.com/prasannawarad/InvestIQ"
                target="_blank"
                rel="noreferrer"
                style={{ ...investiqButtonStyle("primary"), textDecoration: "none" }}
              >
                Open the project on GitHub
              </a>
            )}
            <Link href="/home" style={investiqOutlineCtaStyle()}>
              Back to InvestIQ
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

function Code({ children }: { children: string }) {
  return (
    <code className="rounded px-1.5 py-0.5 text-xs" style={{ backgroundColor: colors.inputBg, wordBreak: "break-all" }}>
      {children}
    </code>
  );
}
