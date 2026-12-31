"use client";

import { useState } from "react";
import { toast } from "sonner";
import { colors, radii } from "@investiq/ui/tokens";
import { announcePreferencesChange } from "../../lib/dataStore";
import { resetDemoData } from "../../lib/demoStore";
import { InvestiqButton } from "../components/investiq/InvestiqButton";

export function ResetDemoData({ onReset }: { onReset: () => void }) {
  const [asking, setAsking] = useState(false);

  function reset() {
    resetDemoData();
    announcePreferencesChange();
    setAsking(false);
    onReset();
    toast.success("Demo data reset.", { description: "You are back to the original portfolio, goals and settings." });
  }

  return (
    <section aria-labelledby="reset-title">
      <h2 id="reset-title" className="mb-4 text-lg" style={{ color: colors.text }}>
        Demo data
      </h2>
      <div className="p-6" style={{ borderRadius: radii.lg, border: `1px solid ${colors.border}`, backgroundColor: colors.cardBg }}>
        <p className="mb-4 text-sm" style={{ color: colors.textMuted }}>
          Your changes are saved in this browser only. Resetting removes your trades, goals and settings and brings back
          the original example.
        </p>
        {asking ? (
          <div className="flex flex-wrap items-center gap-3 text-sm" role="group" aria-label="Confirm reset">
            <span style={{ color: colors.text }}>Remove all your changes?</span>
            <InvestiqButton variant="dangerGhost" size="sm" autoFocus onClick={reset}>
              Yes, reset
            </InvestiqButton>
            <InvestiqButton variant="ghost" size="sm" onClick={() => setAsking(false)}>
              Keep them
            </InvestiqButton>
          </div>
        ) : (
          <InvestiqButton variant="secondary" size="sm" onClick={() => setAsking(true)}>
            Reset demo data
          </InvestiqButton>
        )}
      </div>
    </section>
  );
}
