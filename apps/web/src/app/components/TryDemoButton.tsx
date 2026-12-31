"use client";

import { isLocalDemoMode, startVisitorDemo } from "../../lib/localDemo";
import { InvestiqButton } from "./investiq/InvestiqButton";

/** Offered when accounts are configured. In demo mode there is nothing to switch to. */
export function TryDemoButton({ className = "" }: { className?: string }) {
  if (isLocalDemoMode) return null;
  return (
    <InvestiqButton type="button" variant="secondary" className={className} onClick={startVisitorDemo}>
      Try the demo
    </InvestiqButton>
  );
}
