import Link from "next/link";
import { colors, typography } from "@investiq/ui/tokens";
import { investiqCardStyle } from "../../lib/investiqUi";
import { DemoNotice } from "../components/DemoNotice";

const options = [
  {
    href: `/home?ask=${encodeURIComponent("What should I know today?")}`,
    title: "Show me what's actually happening",
    detail: "Ask Kuber what changed today, in plain words.",
  },
  {
    href: "/rebalance?source=scenario",
    title: "Run a scenario",
    detail: "See what a fall in the market would mean for your own money.",
  },
  {
    href: "/rebalance?source=panic",
    title: "I want to do something protective",
    detail: "Look at a few small, careful changes. You decide whether to make them.",
  },
];

export default function PanicPage() {
  return (
    <main className="investiq-shell fixed inset-0 z-50 overflow-y-auto" style={{ backgroundColor: colors.backgroundPanic }}>
      <div className="mx-auto max-w-3xl px-6 py-10">
        <Link href="/home" className="text-sm hover:underline" style={{ color: colors.textMuted }}>
          ← Back to Home
        </Link>

        <div className="mt-12 text-center sm:mt-20">
          <h1 className="mb-3 text-5xl" style={{ fontFamily: typography.serif }}>
            Take a breath.
          </h1>
          <p style={{ color: colors.textMuted }}>
            Most of the time, the right thing to do is nothing.
          </p>

          <div className="mx-auto mt-10 max-w-xl space-y-4 text-left">
            {options.map(({ href, title, detail }) => (
              <Link
                key={href}
                href={href}
                className="block p-5 no-underline transition-opacity hover:opacity-90"
                style={investiqCardStyle()}
              >
                <span className="block" style={{ color: colors.text }}>
                  {title}
                </span>
                <span className="mt-1 block text-sm" style={{ color: colors.textMuted }}>
                  {detail}
                </span>
              </Link>
            ))}
          </div>
          <DemoNotice className="mt-8" />
        </div>
      </div>
    </main>
  );
}
