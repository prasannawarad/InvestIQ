"use client";

import { useState } from "react";
import { colors } from "@investiq/ui/tokens";
import type { DiscoveryBasketLine } from "../../lib/applyDiscoveryCommit";
import { ASSET_KEYS, ASSET_NAMES, previewBasket } from "../../lib/discovery";
import { formatUsd } from "../../lib/format";
import { investiqFieldStyle } from "../../lib/investiqUi";
import type { SupabaseDashboardData } from "../../lib/supabaseData";
import { InvestiqButton } from "../components/investiq/InvestiqButton";
import { Modal } from "../components/investiq/Modal";

export function AddDialog({
  data,
  basket,
  symbol,
  name,
  max,
  remaining,
  onAdd,
  onClose,
}: {
  data: SupabaseDashboardData;
  basket: DiscoveryBasketLine[];
  symbol: string;
  name: string;
  max: number;
  remaining: number;
  onAdd: (amount: number) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(() => Math.max(1, Math.min(max, Math.round(remaining * 0.1))));
  const valid = Number.isFinite(amount) && amount >= 1 && amount <= max;

  function impact(): string {
    if (!valid) return `Choose between $1 and ${formatUsd(max)}.`;
    const { before, after } = previewBasket(data, [...basket, { symbol, amount_usd: amount }]);
    const [biggest] = ASSET_KEYS.map((key) => ({ key, up: after[key] - before[key] })).sort((a, b) => b.up - a.up);
    return `With your basket, ${ASSET_NAMES[biggest.key].toLowerCase()} would go from ${before[biggest.key].toFixed(1)}% to ${after[biggest.key].toFixed(1)}% of your portfolio.`;
  }

  return (
    <Modal
      title={`Add ${name}`}
      onClose={onClose}
      footer={
        <>
          <InvestiqButton variant="ghost" onClick={onClose}>
            Cancel
          </InvestiqButton>
          <InvestiqButton disabled={!valid} onClick={() => onAdd(amount)}>
            Add to basket
          </InvestiqButton>
        </>
      }
    >
      <label htmlFor="add-amount" className="mb-1.5 block text-sm" style={{ color: colors.textMuted }}>
        Amount ($)
      </label>
      <input
        id="add-amount"
        type="number"
        min={1}
        max={max}
        value={Number.isFinite(amount) ? amount : ""}
        onChange={(event) => setAmount(Math.floor(event.target.valueAsNumber))}
        style={investiqFieldStyle()}
      />
      <input
        type="range"
        aria-label="Amount"
        min={1}
        max={max}
        value={valid ? amount : 1}
        onChange={(event) => setAmount(event.target.valueAsNumber)}
        className="investiq-range mt-5 w-full"
      />
      <p className="mt-4 text-sm" aria-live="polite" style={{ color: valid ? colors.text : colors.coral }}>
        {impact()}
      </p>
      <p className="mt-2 text-xs" style={{ color: colors.textMuted }}>
        You can add up to {formatUsd(max)} here. Nothing is saved until you confirm your basket.
      </p>
    </Modal>
  );
}
