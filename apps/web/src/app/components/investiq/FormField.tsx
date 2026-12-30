"use client";

import type { InputHTMLAttributes } from "react";
import { colors } from "@investiq/ui/tokens";
import { investiqFieldStyle } from "../../../lib/investiqUi";

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
}

/** Label, input and error text, linked so screen readers announce the error. */
export function FormField({ id, label, error, ...input }: FormFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm" style={{ color: colors.textMuted }}>
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        style={{ ...investiqFieldStyle(), colorScheme: "dark", ...(error ? { borderColor: colors.coral } : {}) }}
        {...input}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs" style={{ color: colors.coral }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
