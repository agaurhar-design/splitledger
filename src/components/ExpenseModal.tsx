"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { CATEGORY_OPTIONS } from "@/components/icons";
import {
  CURRENCIES,
  formatMoney,
  getCurrencyMeta,
  parseMoneyToCents,
} from "@/lib/format";
import { calculateSplits } from "@/lib/ledger";
import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Group,
  SplitType,
} from "@/lib/types";

interface ExpenseModalProps {
  group: Group;
  currentUserId: string;
  initialExpense?: Expense | null;
  onClose: () => void;
  onSave: (expense: Omit<Expense, "id" | "createdAt" | "updatedAt">, existingId?: string) => Promise<void>;
}

const SPLIT_TABS: Array<{ id: SplitType; label: string }> = [
  { id: "equal", label: "Equal" },
  { id: "exact", label: "Exact" },
  { id: "percent", label: "Percent" },
  { id: "shares", label: "Shares" },
  { id: "adjustment", label: "Adjust" },
];

export function ExpenseModal({
  group,
  currentUserId,
  initialExpense,
  onClose,
  onSave,
}: ExpenseModalProps) {
  const [description, setDescription] = useState(initialExpense?.description ?? "");
  const [amountInput, setAmountInput] = useState(() => {
    if (!initialExpense) return "";
    const meta = getCurrencyMeta(initialExpense.currency);
    return (initialExpense.totalCents / (meta.decimals === 0 ? 1 : 100)).toFixed(meta.decimals);
  });
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialExpense?.currency ?? group.currency,
  );
  const [category, setCategory] = useState<ExpenseCategory>(
    initialExpense?.category ?? "general",
  );
  const [paidByUid, setPaidByUid] = useState(initialExpense?.paidByUid ?? currentUserId);
  const [date, setDate] = useState(
    initialExpense?.date ?? new Date().toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState(initialExpense?.notes ?? "");
  const [splitType, setSplitType] = useState<SplitType>(
    initialExpense?.splitType ?? "equal",
  );

  const [included, setIncluded] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const m of group.members) {
      map[m.uid] = initialExpense
        ? initialExpense.splits.some((s) => s.uid === m.uid)
        : true;
    }
    return map;
  });

  const [rawValues, setRawValues] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    const meta = getCurrencyMeta(initialExpense?.currency ?? group.currency);
    for (const m of group.members) {
      const existing = initialExpense?.splits.find((s) => s.uid === m.uid);
      if (existing && initialExpense?.splitType === "exact") {
        map[m.uid] = (existing.amountCents / (meta.decimals === 0 ? 1 : 100)).toString();
      } else if (existing?.rawValue !== undefined) {
        map[m.uid] =
          initialExpense?.splitType === "adjustment"
            ? (existing.rawValue / (meta.decimals === 0 ? 1 : 100)).toString()
            : existing.rawValue.toString();
      } else {
        map[m.uid] =
          initialExpense?.splitType === "shares" ? "1" : "";
      }
    }
    return map;
  });

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const totalCents = parseMoneyToCents(amountInput, currency);
  const activeMembers = group.members.filter((m) => included[m.uid]);

  const preview = useMemo(() => {
    if (totalCents <= 0 || activeMembers.length === 0) {
      return { splits: null, error: null };
    }
    try {
      const meta = getCurrencyMeta(currency);
      const scale = meta.decimals === 0 ? 1 : 100;
      const inputs = activeMembers.map((m) => {
        const raw = Number.parseFloat(rawValues[m.uid] ?? "");
        if (splitType === "equal") return { uid: m.uid };
        if (splitType === "exact") {
          return { uid: m.uid, value: Number.isFinite(raw) ? Math.round(raw * scale) : 0 };
        }
        if (splitType === "adjustment") {
          return { uid: m.uid, value: Number.isFinite(raw) ? Math.round(raw * scale) : 0 };
        }
        if (splitType === "shares") {
          return { uid: m.uid, value: Number.isFinite(raw) ? raw : 1 };
        }
        return { uid: m.uid, value: Number.isFinite(raw) ? raw : 0 };
      });
      return { splits: calculateSplits(totalCents, splitType, inputs), error: null };
    } catch (err) {
      return {
        splits: null,
        error: err instanceof Error ? err.message : "Invalid split configuration.",
      };
    }
  }, [totalCents, activeMembers, currency, rawValues, splitType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!description.trim()) {
      setFormError("Please enter a short description.");
      return;
    }
    if (totalCents <= 0) {
      setFormError("Enter an amount greater than zero.");
      return;
    }
    if (!preview.splits) {
      setFormError(preview.error ?? "Check the split amounts below.");
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          groupId: group.id,
          description: description.trim(),
          category,
          currency,
          totalCents,
          paidByUid,
          splitType,
          splits: preview.splits,
          notes: notes.trim() || undefined,
          date,
          createdBy: initialExpense?.createdBy ?? currentUserId,
        },
        initialExpense?.id,
      );
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save expense.");
    } finally {
      setSaving(false);
    }
  };

  const toggleMember = (uid: string) => {
    setIncluded((prev) => ({ ...prev, [uid]: !prev[uid] }));
  };

  const changeSplitTab = (next: SplitType) => {
    setSplitType(next);
    if (next === "shares") {
      setRawValues((prev) => {
        const copy = { ...prev };
        for (const m of group.members) {
          if (!copy[m.uid]) copy[m.uid] = "1";
        }
        return copy;
      });
    } else if (next === "percent" && activeMembers.length > 0) {
      const even = (100 / activeMembers.length).toFixed(2);
      setRawValues((prev) => {
        const copy = { ...prev };
        activeMembers.forEach((m, i) => {
          copy[m.uid] =
            i === 0
              ? (100 - Number(even) * (activeMembers.length - 1)).toFixed(2)
              : even;
        });
        return copy;
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={initialExpense ? "Edit expense" : "Add expense"}
    >
      <div className="w-full sm:max-w-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] sm:rounded-md rounded-t-xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-hairline)]">
          <div>
            <h3 className="text-sm font-semibold">
              {initialExpense ? "Edit expense" : "Add expense"}
            </h3>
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

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded border border-[#f5c2c0] bg-[#fef2f2] text-xs text-[var(--danger-fg)]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7 space-y-1">
              <label htmlFor="exp-desc" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Description
              </label>
              <input
                id="exp-desc"
                type="text"
                required
                autoFocus
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Dinner, groceries, cab..."
                className="w-full h-9 px-3 rounded border border-[var(--border-hairline)] text-sm focus:border-[var(--ink-primary)] outline-none"
              />
            </div>

            <div className="sm:col-span-5 space-y-1">
              <label htmlFor="exp-amount" className="block text-xs font-medium text-[var(--ink-secondary)]">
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
                  id="exp-amount"
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-9 px-3 rounded-r border border-[var(--border-hairline)] text-sm tabular-nums text-right focus:border-[var(--ink-primary)] outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="exp-paidby" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Paid by
              </label>
              <select
                id="exp-paidby"
                value={paidByUid}
                onChange={(e) => setPaidByUid(e.target.value)}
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
              <label htmlFor="exp-category" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Category
              </label>
              <select
                id="exp-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full h-9 px-2.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm outline-none"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="exp-date" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Date
              </label>
              <input
                id="exp-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-9 px-2.5 rounded border border-[var(--border-hairline)] text-sm outline-none"
              />
            </div>
          </div>

          {/* Split Strategy Tabs */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Split method
              </span>
              {totalCents > 0 && preview.splits && (
                <span className="text-[11px] tabular-nums text-[var(--owed-fg)] font-medium">
                  Allocated: {formatMoney(totalCents, currency)}
                </span>
              )}
            </div>

            <div className="flex border border-[var(--border-hairline)] rounded p-0.5 bg-[var(--bg-subtle)] overflow-x-auto">
              {SPLIT_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => changeSplitTab(tab.id)}
                  className={`flex-1 min-w-[64px] px-2 py-1 text-xs font-medium rounded transition-colors duration-150 ${
                    splitType === tab.id
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {preview.error && (
              <p className="text-xs text-[var(--owe-fg)]">{preview.error}</p>
            )}

            <div className="border border-[var(--border-hairline)] rounded divide-y divide-[var(--border-hairline)]">
              {group.members.map((m) => {
                const isChecked = Boolean(included[m.uid]);
                const computed = preview.splits?.find((s) => s.uid === m.uid);
                return (
                  <div
                    key={m.uid}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                  >
                    <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleMember(m.uid)}
                        className="accent-[var(--ink-primary)]"
                      />
                      <span className="truncate font-medium">
                        {m.uid === currentUserId ? "You" : m.name}
                      </span>
                    </label>

                    <div className="flex items-center gap-2 shrink-0">
                      {isChecked && splitType !== "equal" && (
                        <input
                          type="number"
                          step="any"
                          aria-label={`${m.name} ${splitType} value`}
                          value={rawValues[m.uid] ?? ""}
                          onChange={(e) =>
                            setRawValues((prev) => ({
                              ...prev,
                              [m.uid]: e.target.value,
                            }))
                          }
                          placeholder={
                            splitType === "percent"
                              ? "%"
                              : splitType === "shares"
                                ? "1"
                                : splitType === "adjustment"
                                  ? "+/-"
                                  : "0.00"
                          }
                          className="w-20 h-7 px-2 rounded border border-[var(--border-hairline)] text-xs text-right tabular-nums outline-none focus:border-[var(--ink-primary)]"
                        />
                      )}
                      <span className="w-20 text-right text-xs tabular-nums text-[var(--ink-secondary)]">
                        {isChecked && computed
                          ? formatMoney(computed.amountCents, currency)
                          : "—"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="exp-notes" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Notes (optional)
            </label>
            <input
              id="exp-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt reference, invoice number..."
              className="w-full h-9 px-3 rounded border border-[var(--border-hairline)] text-sm focus:border-[var(--ink-primary)] outline-none"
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
              disabled={saving || !preview.splits}
              className="h-9 px-4 rounded bg-[var(--ink-primary)] hover:bg-[#2b2b29] text-white text-xs font-medium disabled:opacity-50"
            >
              {saving ? "Saving..." : initialExpense ? "Save changes" : "Add expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
