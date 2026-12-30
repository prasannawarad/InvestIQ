"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { colors } from "@investiq/ui/tokens";
import { updateFinancialContext } from "../../lib/dataStore";
import { formatUsd } from "../../lib/format";
import { investiqCardStyle } from "../../lib/investiqUi";
import { financialToForm, parseFinancialForm, type FinancialForm, type FormErrors } from "../../lib/profileForm";
import type { JsonRecord } from "../../lib/supabaseData";
import { userMessage } from "../../lib/userError";
import { FormField } from "../components/investiq/FormField";
import { InvestiqButton } from "../components/investiq/InvestiqButton";

const fields: Array<{ key: keyof FinancialForm; label: string; money?: boolean }> = [
  { key: "annual_income", label: "Annual income", money: true },
  { key: "monthly_savings_capacity", label: "Monthly savings", money: true },
  { key: "dependents", label: "Dependents" },
  { key: "emergency_fund_months", label: "Emergency fund (months)" },
];

export function FinancialSection({
  userId,
  context,
  onSaved,
}: {
  userId: string;
  context: JsonRecord;
  onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState<FinancialForm | null>(null);
  const [errors, setErrors] = useState<FormErrors<FinancialForm>>({});
  const [saving, setSaving] = useState(false);
  const saved = financialToForm(context);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    const parsed = parseFinancialForm(form);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setSaving(true);
    try {
      await updateFinancialContext(userId, parsed.value);
      await onSaved();
      setForm(null);
      toast.success("Financial snapshot saved.");
    } catch (error) {
      toast.error(userMessage(error, "Could not save. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mb-6 p-6" style={investiqCardStyle()} aria-labelledby="financial-title">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id="financial-title" className="text-lg" style={{ color: colors.text }}>
          Financial snapshot
        </h2>
        {form ? null : (
          <InvestiqButton
            variant="secondary"
            size="sm"
            aria-label="Edit financial snapshot"
            onClick={() => {
              setErrors({});
              setForm(saved);
            }}
          >
            Edit
          </InvestiqButton>
        )}
      </div>

      {form ? (
        <form onSubmit={(event) => void save(event)} noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map(({ key, label, money }) => (
              <FormField
                key={key}
                id={`financial-${key}`}
                label={money ? `${label} ($)` : label}
                inputMode={key === "dependents" ? "numeric" : "decimal"}
                value={form[key]}
                error={errors[key]}
                onChange={(event) => {
                  setForm({ ...form, [key]: event.target.value });
                  setErrors({ ...errors, [key]: undefined });
                }}
              />
            ))}
          </div>
          <div className="mt-5 flex gap-3">
            <InvestiqButton type="submit" size="sm" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </InvestiqButton>
            <InvestiqButton variant="ghost" size="sm" disabled={saving} onClick={() => setForm(null)}>
              Cancel
            </InvestiqButton>
          </div>
        </form>
      ) : (
        <dl className="space-y-2 text-sm">
          {fields.map(({ key, label, money }) => (
            <div key={key} className="flex justify-between gap-4">
              <dt style={{ color: colors.textMuted }}>{label}</dt>
              <dd style={{ color: colors.text }}>{money ? formatUsd(Number(saved[key])) : saved[key]}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
