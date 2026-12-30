"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { colors } from "@investiq/ui/tokens";
import { investiqCardStyle } from "../../lib/investiqUi";

/** A list of titles that open to show their text, one at a time. */
export function Accordion({ items }: { items: Array<{ title: string; body: string }> }) {
  const [openTitle, setOpenTitle] = useState<string | null>(null);
  const baseId = useId();

  return (
    <div className="space-y-3">
      {items.map(({ title, body }, index) => {
        const open = openTitle === title;
        const panelId = `${baseId}-${index}`;
        return (
          <article key={title} style={investiqCardStyle()}>
            <h3>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpenTitle(open ? null : title)}
                className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
              >
                <span style={{ color: colors.text }}>{title}</span>
                <ChevronDown aria-hidden className={`h-5 w-5 shrink-0 ${open ? "rotate-180" : ""}`} style={{ color: colors.accent }} />
              </button>
            </h3>
            <div id={panelId}>
              {open ? (
                <p className="px-6 pb-4 text-sm" style={{ color: colors.textMuted }}>
                  {body}
                </p>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
