"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { colors, radii, shadows, typography } from "@investiq/ui/tokens";

/**
 * Built on the browser's <dialog>, which keeps focus inside and closes on Escape by itself.
 * Render it only while it should be open.
 */
export function Modal({
  title,
  onClose,
  children,
  footer,
  side = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Slide-over panel on the right instead of a centred box. */
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`investiq-dialog flex-col overflow-hidden p-0 open:flex ${
        side ? "mr-0 ml-auto h-dvh max-h-dvh w-full max-w-[400px]" : "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[520px]"
      }`}
      style={{
        backgroundColor: colors.cardBg,
        color: colors.text,
        border: `1px solid ${colors.border}`,
        borderRadius: side ? 0 : radii.xl,
        boxShadow: shadows.popover,
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="flex shrink-0 items-center justify-between gap-4 border-b p-5" style={{ borderColor: colors.border }}>
        <h2 id={titleId} className="text-xl" style={{ fontFamily: typography.serif }}>
          {title}
        </h2>
        <button type="button" aria-label="Close" className="rounded-full p-1" onClick={onClose}>
          <X className="h-5 w-5" style={{ color: colors.textMuted }} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      {footer ? (
        <div className="flex shrink-0 items-center justify-end gap-3 border-t p-5" style={{ borderColor: colors.border }}>
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}
