import { colors } from "@investiq/ui/tokens";
import { TryDemoButton } from "./TryDemoButton";

/** What a page shows before its data arrives, or when it could not be loaded. */
export function LoadStatus({ failed, what, loading = "Loading..." }: { failed: boolean; what: string; loading?: string }) {
  if (!failed) return <p style={{ color: colors.textMuted }}>{loading}</p>;
  return (
    <div>
      <p role="alert" style={{ color: colors.coral }}>
        We could not load {what}. Please refresh the page.
      </p>
      <TryDemoButton className="mt-4" />
    </div>
  );
}
