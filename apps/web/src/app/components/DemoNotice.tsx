import { colors } from "@investiq/ui/tokens";
import { isLocalDemoMode } from "../../lib/localDemo";

export function DemoNotice({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs ${className}`} style={{ color: colors.textMuted }}>
      {isLocalDemoMode ? "Demo with example data. Not financial advice." : "Not financial advice."}
    </p>
  );
}

/** Next to every Confirm button. */
export function NoRealTrades({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs ${className}`} style={{ color: colors.textMuted }}>
      This only updates your numbers in InvestIQ. No real trades are placed. Not financial advice.
    </p>
  );
}
