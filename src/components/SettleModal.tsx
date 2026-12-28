"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { CURRENCIES, getCurrencyMeta, parseMoneyToCents } from "@/lib/format";
import type { CurrencyCode, Group, Settlement, SettlementMethod, Transfer } from "@/lib/types";

interface SettleModalProps {
  group: Group;
  currentUserId: string;
  initialTransfer?: Transfer | null;
  onClose: () => void;
  onSave: (settlement: Omit<Settlement, "id" | "createdAt">) => Promise<void>;
}

const METHODS: Array<{ value: SettlementMethod; label: string }> = [
  { value: "upi", label: "UPI" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

export function SettleModal({
  group,
  currentUserId,
  initialTransfer,
  onClose,
  onSave,
}: SettleModalProps) {
  const defaultTo =
    initialTransfer?.toUid ??
    group.members.find((m) => m.uid !== currentUserId)?.uid ??
    currentUserId;

  const [fromUid, setFromUid] = useState(initialTransfer?.fromUid ?? currentUserId);
  const [toUid, setToUid] = useState(defaultTo);
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialTransfer?.currency ?? group.currency,
  );
  const [amountInput, setAmountInput] = useState(() => {
    if (!initialTransfer) return "";
    const meta = getCurrencyMeta(initialTransfer.currency);
    return (initialTransfer.amountCents / (meta.decimals === 0 ? 1 : 100)).toFixed(meta.decimals);
  });
  const [method, setMethod] = useState<SettlementMethod>("upi");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fromUid === toUid) {
      setError("Payer and recipient must be different people.");
      return;
    }
    const amountCents = parseMoneyToCents(amountInput, currency);
    if (amountCents <= 0) {
      setError("Enter a valid positive settlement amount.");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        groupId: group.id,
        fromUid,
        toUid,
        currency,
        amountCents,
        method,
        note: note.trim() || undefined,
        date,
        createdBy: currentUserId,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record payment.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Record settlement"
    >
      <div className="w-full sm:max-w-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] sm:rounded-md rounded-t-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-hairline)]">
          <div>
            <h3 className="text-sm font-semibold">Record a payment</h3>
            <p className="text-xs text-[var(--ink-muted)]">{group.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-4 space-y-3.5">
          {error && (
            <div className="px-3 py-2 rounded border border-[#f5c2c0] bg-[#fef2f2] text-xs text-[var(--danger-fg)]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="set-from" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Paid by
              </label>
              <select
                id="set-from"
                value={fromUid}
                onChange={(e) => setFromUid(e.target.value)}
                className="w-full h-9 px-2.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm outline-none"
              >
                {group.members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.uid === currentUserId ? "You" : m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="set-to" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Paid to
              </label>
              <select
                id="set-to"
                value={toUid}
                onChange={(e) => setToUid(e.target.value)}
                className="w-full h-9 px-2.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm outline-none"
              >
                {group.members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.uid === currentUserId ? "You" : m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="set-amount" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Amount
            </label>
            <div className="flex">
              <select
                aria-label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="h-9 px-2 rounded-l border border-r-0 border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-medium outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                id="set-amount"
                type="number"
                step="any"
                min="0"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full h-9 px-3 rounded-r border border-[var(--border-hairline)] text-sm tabular-nums text-right outline-none focus:border-[var(--ink-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="set-method" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Method
              </label>
              <select
                id="set-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as SettlementMethod)}
                className="w-full h-9 px-2.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm outline-none"
              >
                {METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="set-date" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Date
              </label>
              <input
                id="set-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-9 px-2.5 rounded border border-[var(--border-hairline)] text-sm outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="set-note" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Reference note (optional)
            </label>
            <input
              id="set-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="UPI ref, bank memo..."
              className="w-full h-9 px-3 rounded border border-[var(--border-hairline)] text-sm outline-none focus:border-[var(--ink-primary)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded bg-[var(--owed-fg)] hover:bg-[#0d645d] text-white text-xs font-medium disabled:opacity-50"
            >
              {saving ? "Recording..." : "Record payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
