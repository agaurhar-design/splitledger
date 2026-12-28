import type { CurrencyCode, Expense, MemberProfile, Settlement } from "./types.ts";

const CURRENCY_META: Record<CurrencyCode, { symbol: string; decimals: number; locale: string }> = {
  INR: { symbol: "₹", decimals: 2, locale: "en-IN" },
  USD: { symbol: "$", decimals: 2, locale: "en-US" },
  EUR: { symbol: "€", decimals: 2, locale: "de-DE" },
  GBP: { symbol: "£", decimals: 2, locale: "en-GB" },
  AED: { symbol: "AED ", decimals: 2, locale: "en-AE" },
  JPY: { symbol: "¥", decimals: 0, locale: "ja-JP" },
};

export const CURRENCIES: CurrencyCode[] = ["INR", "USD", "EUR", "GBP", "AED", "JPY"];

export function getCurrencyMeta(currency: CurrencyCode) {
  return CURRENCY_META[currency] ?? CURRENCY_META.INR;
}

export function formatMoney(amountCents: number, currency: CurrencyCode, showSign = false): string {
  const meta = getCurrencyMeta(currency);
  const abs = Math.abs(amountCents);
  const divisor = meta.decimals === 0 ? 1 : 100;
  const formatted = new Intl.NumberFormat(meta.locale, {
    style: "currency",
    currency,
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  }).format(abs / divisor);

  if (amountCents < 0) return `−${formatted}`;
  if (showSign && amountCents > 0) return `+${formatted}`;
  return formatted;
}

export function parseMoneyToCents(input: string, currency: CurrencyCode): number {
  const cleaned = input.replace(/[^0-9.]/g, "");
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const meta = getCurrencyMeta(currency);
  return meta.decimals === 0 ? Math.round(num) : Math.round(num * 100);
}

export function formatDateShort(isoDate: string): string {
  const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatDateHeader(isoDate: string): string {
  const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const today = new Date();
  const ymd = (dt: Date) => dt.toISOString().slice(0, 10);
  if (ymd(d) === ymd(today)) return "Today";
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (ymd(d) === ymd(yesterday)) return "Yesterday";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export function exportLedgerCsv(
  expenses: Expense[],
  settlements: Settlement[],
  membersById: Map<string, MemberProfile>,
  groupName?: string,
): void {
  const headers = [
    "Date",
    "Type",
    "Description",
    "Category",
    "Currency",
    "Amount",
    "Paid By",
    "Split Details",
    "Notes",
  ];

  const rows: Array<Array<string | number>> = [];

  for (const exp of expenses) {
    const meta = getCurrencyMeta(exp.currency);
    const divisor = meta.decimals === 0 ? 1 : 100;
    const paidBy = membersById.get(exp.paidByUid)?.name ?? exp.paidByUid;
    const splitSummary = exp.splits
      .map((s) => `${membersById.get(s.uid)?.name ?? s.uid}: ${(s.amountCents / divisor).toFixed(meta.decimals)}`)
      .join("; ");
    rows.push([
      exp.date,
      "Expense",
      exp.description,
      exp.category,
      exp.currency,
      (exp.totalCents / divisor).toFixed(meta.decimals),
      paidBy,
      splitSummary,
      exp.notes ?? "",
    ]);
  }

  for (const s of settlements) {
    const meta = getCurrencyMeta(s.currency);
    const divisor = meta.decimals === 0 ? 1 : 100;
    const from = membersById.get(s.fromUid)?.name ?? s.fromUid;
    const to = membersById.get(s.toUid)?.name ?? s.toUid;
    rows.push([
      s.date,
      "Settlement",
      `${from} paid ${to}`,
      s.method,
      s.currency,
      (s.amountCents / divisor).toFixed(meta.decimals),
      from,
      `To: ${to}`,
      s.note ?? "",
    ]);
  }

  rows.sort((a, b) => String(b[0]).localeCompare(String(a[0])));

  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const slug = (groupName ?? "splitledger-export")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  link.href = url;
  link.download = `${slug || "splitledger"}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
