"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { GoalInput } from "@investiq/data";
import { colors, radii } from "@investiq/ui/tokens";
import { addGoal, deleteGoal, updateGoal } from "../../lib/dataStore";
import { formatUsd } from "../../lib/format";
import { investiqCardStyle } from "../../lib/investiqUi";
import { EMPTY_GOAL_FORM, formatDay, goalPercent, goalToForm } from "../../lib/profileForm";
import type { GoalRow } from "../../lib/supabaseData";
import { userMessage } from "../../lib/userError";
import { InvestiqButton } from "../components/investiq/InvestiqButton";
import { GoalForm } from "./GoalForm";

/** Only one thing is open at a time: the add form, one edit form, or one delete question. */
type Open = { kind: "add" } | { kind: "edit" | "delete"; goalId: string } | null;

export function GoalsSection({
  userId,
  goals,
  onSaved,
}: {
  userId: string;
  goals: GoalRow[];
  onSaved: () => Promise<void>;
}) {
  const [open, setOpen] = useState<Open>(null);
  const [deleting, setDeleting] = useState(false);

  async function run(action: () => Promise<unknown>, success: string, failure: string): Promise<boolean> {
    try {
      await action();
      await onSaved();
      setOpen(null);
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(userMessage(error, failure));
      return false;
    }
  }

  async function remove(goal: GoalRow) {
    setDeleting(true);
    await run(() => deleteGoal(userId, goal.id), `${goal.name} deleted.`, "Could not delete this goal. Please try again.");
    setDeleting(false);
  }

  return (
    <section className="mb-6 p-6" style={investiqCardStyle()} aria-labelledby="goals-title">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id="goals-title" className="text-lg" style={{ color: colors.text }}>
          Goals
        </h2>
        {open?.kind === "add" ? null : (
          <InvestiqButton variant="secondary" size="sm" onClick={() => setOpen({ kind: "add" })}>
            + Add goal
          </InvestiqButton>
        )}
      </div>

      <div className="space-y-4">
        {open?.kind === "add" ? (
          <div className="p-4" style={panelStyle}>
            <GoalForm
              id="goal-new"
              initial={EMPTY_GOAL_FORM}
              submitLabel="Add goal"
              onCancel={() => setOpen(null)}
              onSubmit={(goal: GoalInput) =>
                run(() => addGoal(userId, goal), `${goal.name} added.`, "Could not add this goal. Please try again.")
              }
            />
          </div>
        ) : null}

        {goals.length === 0 && open?.kind !== "add" ? (
          <p className="text-sm" style={{ color: colors.textMuted }}>
            No goals yet. Add one so Kuber can tell you how a change affects it.
          </p>
        ) : null}

        {goals.map((goal) => {
          const active = open && open.kind !== "add" && open.goalId === goal.id ? open.kind : null;
          const percent = goalPercent(goal);
          return (
            <article key={goal.id} className="p-4" style={panelStyle} aria-label={goal.name}>
              {active === "edit" ? (
                <GoalForm
                  id={`goal-${goal.id}`}
                  initial={goalToForm(goal)}
                  savedDate={goal.target_date.slice(0, 10)}
                  submitLabel="Save goal"
                  onCancel={() => setOpen(null)}
                  onSubmit={(next: GoalInput) =>
                    run(
                      () => updateGoal(userId, goal.id, next),
                      `${next.name} saved.`,
                      "Could not save this goal. Please try again.",
                    )
                  }
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                    <h3 className="min-w-0 break-words font-semibold" style={{ color: colors.text }}>
                      {goal.name}
                    </h3>
                    <span style={{ color: colors.textMuted }}>
                      {formatUsd(goal.current_progress)} of {formatUsd(goal.target_amount)}
                    </span>
                  </div>
                  <div
                    className="my-3 h-2 overflow-hidden"
                    style={{ borderRadius: radii.pill, backgroundColor: colors.border }}
                    role="progressbar"
                    aria-label={`${goal.name} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                  >
                    <div className="h-full" style={{ width: `${percent}%`, backgroundColor: colors.accent }} />
                  </div>
                  <p className="text-xs" style={{ color: colors.textMuted }}>
                    {percent}% saved · Target {formatDay(goal.target_date)} · {priorityLabel(goal.priority)} priority
                  </p>

                  {active === "delete" ? (
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm" role="group" aria-label="Confirm delete">
                      <span style={{ color: colors.text }}>Delete this goal?</span>
                      <InvestiqButton
                        variant="dangerGhost"
                        size="sm"
                        autoFocus
                        disabled={deleting}
                        onClick={() => void remove(goal)}
                      >
                        {deleting ? "Deleting…" : "Yes, delete"}
                      </InvestiqButton>
                      <InvestiqButton variant="ghost" size="sm" disabled={deleting} onClick={() => setOpen(null)}>
                        Keep it
                      </InvestiqButton>
                    </div>
                  ) : (
                    <div className="mt-3 flex gap-2">
                      <InvestiqButton
                        variant="secondary"
                        size="sm"
                        aria-label={`Edit ${goal.name}`}
                        onClick={() => setOpen({ kind: "edit", goalId: goal.id })}
                      >
                        Edit
                      </InvestiqButton>
                      <InvestiqButton
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${goal.name}`}
                        onClick={() => setOpen({ kind: "delete", goalId: goal.id })}
                      >
                        Delete
                      </InvestiqButton>
                    </div>
                  )}
                </>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

const panelStyle = {
  borderRadius: radii.lg,
  border: `1px solid ${colors.border}`,
  backgroundColor: colors.surface,
};

function priorityLabel(priority: string): string {
  return priority.charAt(0).toUpperCase() + priority.slice(1);
}
