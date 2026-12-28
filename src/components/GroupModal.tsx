"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { CURRENCIES } from "@/lib/format";
import type { CurrencyCode, GroupType, MemberProfile } from "@/lib/types";

interface GroupModalProps {
  onClose: () => void;
  onCreate: (data: {
    name: string;
    type: GroupType;
    currency: CurrencyCode;
    simplifyDebts: boolean;
    extraMembers: Array<Pick<MemberProfile, "name" | "email">>;
  }) => Promise<void>;
}

const GROUP_TYPES: Array<{ value: GroupType; label: string }> = [
  { value: "trip", label: "Trip" },
  { value: "home", label: "Home" },
  { value: "couple", label: "Couple" },
  { value: "other", label: "Other" },
];

export function GroupModal({ onClose, onCreate }: GroupModalProps) {
  const [name, setName] = useState("");
  const [type, setType] = useState<GroupType>("trip");
  const [currency, setCurrency] = useState<CurrencyCode>("INR");
  const [simplifyDebts, setSimplifyDebts] = useState(true);
  const [members, setMembers] = useState<Array<{ name: string; email: string }>>([
    { name: "", email: "" },
  ]);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onCreate({
        name: name.trim(),
        type,
        currency,
        simplifyDebts,
        extraMembers: members
          .map((m) => ({ name: m.name.trim(), email: m.email.trim() }))
          .filter((m) => m.name.length > 0),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create group"
    >
      <div className="w-full sm:max-w-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] sm:rounded-md rounded-t-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-hairline)]">
          <h3 className="text-sm font-semibold">Create a group</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-4 space-y-4">
          <div className="space-y-1">
            <label htmlFor="grp-name" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Group name
            </label>
            <input
              id="grp-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ladakh roadtrip, Flat 402..."
              className="w-full h-9 px-3 rounded border border-[var(--border-hairline)] text-sm outline-none focus:border-[var(--ink-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="grp-type" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Type
              </label>
              <select
                id="grp-type"
                value={type}
                onChange={(e) => setType(e.target.value as GroupType)}
                className="w-full h-9 px-2.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm outline-none"
              >
                {GROUP_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="grp-curr" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Default currency
              </label>
              <select
                id="grp-curr"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full h-9 px-2.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 py-2 border-y border-[var(--border-hairline)] cursor-pointer">
            <div>
              <p className="text-xs font-medium text-[var(--ink-primary)]">Simplify group debts</p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Automatically collapse chains to fewer transfers.
              </p>
            </div>
            <input
              type="checkbox"
              checked={simplifyDebts}
              onChange={(e) => setSimplifyDebts(e.target.checked)}
              className="accent-[var(--ink-primary)] h-4 w-4"
            />
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Members (besides you)
              </span>
              <button
                type="button"
                onClick={() => setMembers((prev) => [...prev, { name: "", email: "" }])}
                className="text-xs font-medium text-[var(--ink-primary)] flex items-center gap-1 hover:underline"
              >
                <Plus className="h-3 w-3" /> Add person
              </button>
            </div>
            <div className="space-y-2">
              {members.map((m, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Name"
                    value={m.name}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, name: e.target.value } : row,
                        ),
                      )
                    }
                    className="flex-1 h-8 px-2.5 rounded border border-[var(--border-hairline)] text-xs outline-none focus:border-[var(--ink-primary)]"
                  />
                  <input
                    type="email"
                    placeholder="Email (optional)"
                    value={m.email}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, email: e.target.value } : row,
                        ),
                      )
                    }
                    className="flex-1 h-8 px-2.5 rounded border border-[var(--border-hairline)] text-xs outline-none focus:border-[var(--ink-primary)]"
                  />
                  {members.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setMembers((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 rounded text-[var(--ink-muted)] hover:text-[var(--danger-fg)]"
                      aria-label="Remove member"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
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
              disabled={saving || !name.trim()}
              className="h-9 px-4 rounded bg-[var(--ink-primary)] hover:bg-[#2b2b29] text-white text-xs font-medium disabled:opacity-50"
            >
              {saving ? "Creating..." : "Create group"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
