"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { colors, typography } from "@investiq/ui/tokens";
import { decodeSymbol } from "../../../../lib/decodeSymbol";
import PreviewDetail from "./PreviewDetail";

function LoadingShell({ rawSymbol }: { rawSymbol: string }) {
  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <div className="mx-auto max-w-[1100px]">
        <Link href="/Kuber" className="text-sm" style={{ color: colors.textMuted }}>
          ← Back to Kuber
        </Link>
        <p className="mt-6" style={{ color: colors.textMuted, fontFamily: typography.sans }}>
          Loading {decodeSymbol(rawSymbol).toUpperCase()}…
        </p>
      </div>
    </main>
  );
}

export default function KuberPreviewPage() {
  const params = useParams<{ symbol: string }>();
  const rawSymbol = String(params.symbol ?? "");

  return (
    <Suspense fallback={<LoadingShell rawSymbol={rawSymbol} />}>
      <PreviewDetail symbol={decodeSymbol(rawSymbol)} />
    </Suspense>
  );
}
