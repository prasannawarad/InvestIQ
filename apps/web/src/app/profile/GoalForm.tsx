"use client";

import { useState, type FormEvent } from "react";
import type { GoalInput } from "@investiq/data";
import { colors } from "@investiq/ui/tokens";
import { investiqFieldStyle } from "../../lib/investiqUi";
import { parseGoalForm, todayLocal, type FormErrors, type GoalForm as GoalFormValues } from "../../lib/profileForm";
import { FormField } from "../components/investiq/FormField";
import { InvestiqButton } from "../components/investiq/InvestiqButton";

const levels = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export function GoalForm({
  id,
  initial,
  savedDate,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  id: string;
  initial: GoalFormValues;
  /** The date already stored on this goal, which stays allowed even if it has passed. */
  savedDate?: string;
  submitLabel: string;
  /** Resolves to true when saved. The form stays open, with its values, when it was not. */
  onSubmit: (goal: GoalInput) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<GoalInput>>({});
  const [saving, setSaving] = useState(false);
  const set = (key: keyof GoalFormValues) => (event: { target: { value: string } }) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseGoalForm(form, todayLocal(), savedDate);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    const saved = await onSubmit(parsed.value);
    if (!saved) setSaving(false);
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate aria-label={submitLabel}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FormField id={`${id}-name`} label="Goal name" value={form.name} error={errors.name} onChange={set("name")} autoFocus />
        </div>
        <FormField
          id={`${id}-target`}
          label="Target amount ($)"
          inputMode="decimal"
          value={form.target_amount}
          error={errors.target_amount}
          onChange={set("target_amount")}
        />
        <FormField
          id={`${id}-progress`}
          label="Saved so far ($)"
          inputMode="decimal"
          value={form.current_progress}
          error={errors.current_progress}
          onChange={set("current_progress")}
        />
        <FormField
          id={`${id}-date`}
          label="Target date"
          type="date"
          min={todayLocal()}
          value={form.target_date}
          error={errors.target_date}
          onChange={set("target_date")}
        />
        <LevelSelect id={`${id}-priority`} label="Priority" value={form.priority} onChange={set("priority")} />
        <LevelSelect
          id={`${id}-flexibility`}
          label="How flexible is the date?"
          value={form.flexibility}
          onChange={set("flexibility")}
        />
      </div>
      <div className="mt-5 flex gap-3">
        <InvestiqButton type="submit" size="sm" disabled={saving}>
          {saving ? "Saving…" : submitLabel}
        </InvestiqButton>
        <InvestiqButton variant="ghost" size="sm" disabled={saving} onClick={onCancel}>
          Cancel
        </InvestiqButton>
      </div>
    </form>
  );
}

function LevelSelect({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (event: { target: { value: string } }) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm" style={{ color: colors.textMuted }}>
        {label}
      </label>
      <select id={id} value={value} onChange={onChange} style={{ ...investiqFieldStyle(), colorScheme: "dark" }}>
        {levels.map((level) => (
          <option key={level.value} value={level.value}>
            {level.label}
          </option>
        ))}
      </select>
    </div>
  );
}
