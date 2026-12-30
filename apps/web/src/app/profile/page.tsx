"use client";

import { colors, typography } from "@investiq/ui/tokens";
import { investiqCardStyle } from "../../lib/investiqUi";
import { useDashboard } from "../../lib/useDashboard";
import { FinancialSection } from "./FinancialSection";
import { GoalsSection } from "./GoalsSection";

export default function ProfilePage() {
  const { userId, data, failed, reload } = useDashboard();

  if (!data || !userId) {
    return (
      <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
        <p style={{ color: failed ? colors.coral : colors.textMuted }}>
          {failed ? "We could not load your profile. Please refresh the page." : "Loading profile..."}
        </p>
      </main>
    );
  }

  const { profile, goals } = data;
  const about = [
    ["Name", profile.name],
    ["Age", profile.age],
    ["Occupation", profile.occupation],
    ["Location", profile.location],
  ];
  const persona = String(profile.risk_profile.persona_label ?? "Balanced");
  const tolerance = String(profile.risk_profile.risk_tolerance ?? "medium");

  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <div className="mx-auto max-w-[720px]">
        <h1 className="mb-8 text-4xl" style={{ color: colors.text, fontFamily: typography.serif }}>
          Profile
        </h1>

        <section className="mb-6 p-6" style={investiqCardStyle()} aria-labelledby="about-title">
          <h2 id="about-title" className="mb-4 text-lg" style={{ color: colors.text }}>
            About me
          </h2>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            {about.map(([label, value]) => (
              <div key={label}>
                <dt style={{ color: colors.textMuted }}>{label}</dt>
                <dd style={{ color: colors.text }}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <FinancialSection userId={userId} context={profile.financial_context} onSaved={reload} />
        <GoalsSection userId={userId} goals={goals} onSaved={reload} />

        <section className="p-6" style={investiqCardStyle()} aria-labelledby="risk-title">
          <h2 id="risk-title" className="mb-2 text-lg" style={{ color: colors.text }}>
            Risk profile summary
          </h2>
          <p className="text-sm" style={{ color: colors.textMuted }}>
            You&apos;re a {persona} investor with {tolerance} risk tolerance. You can change this in Settings.
          </p>
        </section>
      </div>
    </main>
  );
}
