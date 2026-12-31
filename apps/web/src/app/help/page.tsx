import Link from "next/link";
import { colors, typography } from "@investiq/ui/tokens";
import { GLOSSARY } from "../../lib/glossary";
import { investiqCardStyle } from "../../lib/investiqUi";
import { Accordion } from "../components/Accordion";

const glossary = Object.entries(GLOSSARY).map(([title, body]) => ({ title, body }));

const faqs = [
  {
    title: "How often should I rebalance?",
    body: "Once or twice a year is enough for most people. InvestIQ suggests it when part of your mix is 5 percentage points or more away from your plan.",
  },
  {
    title: "What if markets crash?",
    body: "Drops are a normal part of investing. Open Rebalance and pick a scenario to see what a fall would do to your own portfolio before you decide anything.",
  },
  {
    title: "Can I change my risk level or my goals?",
    body: "Yes. Your risk level is in Settings. Your goals and finances are in Profile.",
  },
  {
    title: "Does InvestIQ buy or sell anything for me?",
    body: "No. It is not connected to a broker. Confirming a change only updates the portfolio saved in InvestIQ.",
  },
  {
    title: "Why does Kuber say an answer was prepared?",
    body: "Kuber uses a live AI model when one is available. When it is not, you get an answer we wrote in advance, and we tell you so.",
  },
  {
    title: "What happens when I use the microphone?",
    body: "Your browser turns your speech into text, and some browsers send the audio to their own speech service to do it. The text goes into the message box, and nothing is sent to Kuber until you press send.",
  },
];

export default function HelpPage() {
  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <div className="mx-auto max-w-[800px]">
        <h1 className="mb-8 text-4xl" style={{ color: colors.text, fontFamily: typography.serif }}>
          Help
        </h1>

        <section id="glossary" className="mb-12 scroll-mt-20">
          <h2 className="mb-6 text-2xl" style={{ color: colors.text }}>
            Quick glossary
          </h2>
          <Accordion items={glossary} />
        </section>

        <section className="mb-12">
          <h2 className="mb-6 text-2xl" style={{ color: colors.text }}>
            Common questions
          </h2>
          <Accordion items={faqs} />
        </section>

        <section className="p-6" style={investiqCardStyle()}>
          <h2 className="mb-2 text-lg" style={{ color: colors.text }}>
            Contact us
          </h2>
          <p className="text-sm" style={{ color: colors.textMuted }}>
            InvestIQ is a hackathon project, so there is no support team. You can report a problem on{" "}
            <Link
              href="https://github.com/prasannawarad/InvestIQ/issues"
              target="_blank"
              rel="noreferrer"
              className="underline"
              style={{ color: colors.accent }}
            >
              the project&apos;s GitHub page
            </Link>
            . Please do not share personal or financial details there. For advice about your own money, talk to a licensed
            adviser.
          </p>
        </section>
      </div>
    </main>
  );
}
