import type {
  CurrencyCode,
  Expense,
  ExpenseSplit,
  MemberBalance,
  Settlement,
  SplitType,
  Transfer,
} from "./types.ts";

export interface SplitInputItem {
  uid: string;
  value?: number; // exact cents, percentage (0-100), share weight, or adjustment cents
}

/**
 * Computes exact integer minor-unit (cents/paise) splits so the sum of
 * resulting `amountCents` ALWAYS equals `totalCents` with zero float drift.
 */
export function calculateSplits(
  totalCents: number,
  splitType: SplitType,
  inputs: SplitInputItem[],
): ExpenseSplit[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) {
    throw new Error("Total amount must be a positive integer in minor units.");
  }
  if (inputs.length === 0) {
    throw new Error("At least one participant is required.");
  }

  const seen = new Set<string>();
  for (const item of inputs) {
    if (seen.has(item.uid)) {
      throw new Error(`Duplicate participant in split: ${item.uid}`);
    }
    seen.add(item.uid);
  }

  if (splitType === "equal") {
    const count = inputs.length;
    const base = Math.floor(totalCents / count);
    const remainder = totalCents - base * count;
    return inputs.map((item, idx) => ({
      uid: item.uid,
      amountCents: base + (idx < remainder ? 1 : 0),
    }));
  }

  if (splitType === "exact") {
    let sum = 0;
    const splits: ExpenseSplit[] = inputs.map((item) => {
      const val = Math.round(item.value ?? 0);
      if (!Number.isInteger(val) || val < 0) {
        throw new Error("Exact split amounts must be non-negative.");
      }
      sum += val;
      return { uid: item.uid, amountCents: val, rawValue: val };
    });
    if (sum !== totalCents) {
      throw new Error(
        `Exact split amounts must sum to ${totalCents}, got ${sum}.`,
      );
    }
    return splits;
  }

  if (splitType === "percent") {
    const pctSum = inputs.reduce((acc, item) => acc + (item.value ?? 0), 0);
    if (Math.abs(pctSum - 100) > 0.01) {
      throw new Error(`Percentages must sum to 100%, got ${pctSum.toFixed(2)}%.`);
    }
    for (const item of inputs) {
      if ((item.value ?? 0) < 0) {
        throw new Error("Percentages cannot be negative.");
      }
    }
    return distributeByWeights(
      totalCents,
      inputs.map((item) => ({ uid: item.uid, weight: item.value ?? 0 })),
    );
  }

  if (splitType === "shares") {
    const totalWeight = inputs.reduce((acc, item) => acc + (item.value ?? 0), 0);
    if (totalWeight <= 0) {
      throw new Error("Total shares must be greater than zero.");
    }
    for (const item of inputs) {
      if ((item.value ?? 0) < 0) {
        throw new Error("Share values cannot be negative.");
      }
    }
    return distributeByWeights(
      totalCents,
      inputs.map((item) => ({ uid: item.uid, weight: item.value ?? 0 })),
    );
  }

  // adjustment: each person pays equal share of (total - sum(adjustments)) + adjustment
  const adjValues = inputs.map((item) => Math.round(item.value ?? 0));
  const adjSum = adjValues.reduce((acc, v) => acc + v, 0);
  const remaining = totalCents - adjSum;
  if (remaining < 0) {
    throw new Error("Adjustments exceed total expense amount.");
  }
  const base = Math.floor(remaining / inputs.length);
  const rem = remaining - base * inputs.length;
  const splits: ExpenseSplit[] = inputs.map((item, idx) => {
    const amountCents = base + (idx < rem ? 1 : 0) + adjValues[idx];
    if (amountCents < 0) {
      throw new Error("An adjustment made a participant share negative.");
    }
    return { uid: item.uid, amountCents, rawValue: adjValues[idx] };
  });
  return splits;
}

/**
 * Largest-remainder (Hamilton) method so weighted allocations ALWAYS sum to `totalCents`.
 */
function distributeByWeights(
  totalCents: number,
  weighted: Array<{ uid: string; weight: number }>,
): ExpenseSplit[] {
  const totalWeight = weighted.reduce((acc, w) => acc + w.weight, 0);
  const raw = weighted.map((item, index) => {
    const exact = (totalCents * item.weight) / totalWeight;
    const floor = Math.floor(exact);
    return {
      uid: item.uid,
      index,
      weight: item.weight,
      floor,
      frac: exact - floor,
    };
  });

  const floorSum = raw.reduce((acc, r) => acc + r.floor, 0);
  let leftover = totalCents - floorSum;

  const sortedByFrac = [...raw].sort(
    (a, b) => b.frac - a.frac || a.index - b.index,
  );
  const extra = new Set<number>();
  for (let i = 0; i < leftover && i < sortedByFrac.length; i++) {
    extra.add(sortedByFrac[i].index);
  }

  return raw.map((r) => ({
    uid: r.uid,
    amountCents: r.floor + (extra.has(r.index) ? 1 : 0),
    rawValue: r.weight,
  }));
}

/**
 * Calculates net balance per user per currency from expenses and settlements.
 * Positive = owed money; negative = owes money.
 */
export function calculateNetBalances(
  expenses: Expense[],
  settlements: Settlement[],
): Map<CurrencyCode, Map<string, number>> {
  const byCurrency = new Map<CurrencyCode, Map<string, number>>();

  const addDelta = (currency: CurrencyCode, uid: string, delta: number) => {
    if (delta === 0) return;
    let map = byCurrency.get(currency);
    if (!map) {
      map = new Map<string, number>();
      byCurrency.set(currency, map);
    }
    map.set(uid, (map.get(uid) ?? 0) + delta);
  };

  for (const exp of expenses) {
    addDelta(exp.currency, exp.paidByUid, exp.totalCents);
    for (const split of exp.splits) {
      addDelta(exp.currency, split.uid, -split.amountCents);
    }
  }

  for (const s of settlements) {
    // `fromUid` paid `toUid`: `fromUid` owes less (+), `toUid` is owed less (-)
    addDelta(s.currency, s.fromUid, s.amountCents);
    addDelta(s.currency, s.toUid, -s.amountCents);
  }

  return byCurrency;
}

/**
 * Returns flattened member balance list sorted by magnitude.
 */
export function getMemberBalances(
  expenses: Expense[],
  settlements: Settlement[],
): MemberBalance[] {
  const byCurrency = calculateNetBalances(expenses, settlements);
  const result: MemberBalance[] = [];
  for (const [currency, map] of byCurrency.entries()) {
    for (const [uid, netCents] of map.entries()) {
      if (netCents !== 0) {
        result.push({ uid, currency, netCents });
      }
    }
  }
  return result.sort((a, b) => Math.abs(b.netCents) - Math.abs(a.netCents));
}

/**
 * Computes direct (unsimplified) pairwise debts by netting edges between each pair of users.
 */
export function calculateDirectTransfers(
  expenses: Expense[],
  settlements: Settlement[],
): Transfer[] {
  const pairMap = new Map<string, number>();
  const makeKey = (currency: CurrencyCode, a: string, b: string) =>
    a < b ? `${currency}|${a}|${b}` : `${currency}|${b}|${a}`;

  const addEdge = (
    currency: CurrencyCode,
    fromUid: string,
    toUid: string,
    amountCents: number,
  ) => {
    if (fromUid === toUid || amountCents === 0) return;
    const key = makeKey(currency, fromUid, toUid);
    const sign = fromUid < toUid ? 1 : -1;
    pairMap.set(key, (pairMap.get(key) ?? 0) + sign * amountCents);
  };

  for (const exp of expenses) {
    for (const split of exp.splits) {
      if (split.uid !== exp.paidByUid) {
        addEdge(exp.currency, split.uid, exp.paidByUid, split.amountCents);
      }
    }
  }

  for (const s of settlements) {
    // Paying `toUid` reduces debt from `fromUid` -> `toUid`
    addEdge(s.currency, s.toUid, s.fromUid, s.amountCents);
  }

  const transfers: Transfer[] = [];
  for (const [key, value] of pairMap.entries()) {
    if (value === 0) continue;
    const [currency, first, second] = key.split("|") as [
      CurrencyCode,
      string,
      string,
    ];
    if (value > 0) {
      transfers.push({ fromUid: first, toUid: second, currency, amountCents: value });
    } else {
      transfers.push({ fromUid: second, toUid: first, currency, amountCents: -value });
    }
  }

  return transfers.sort((a, b) => b.amountCents - a.amountCents);
}

/**
 * Min-cash-flow debt simplification (greedy debtor/creditor matching).
 * Preserves every member's exact net balance while minimizing total transactions.
 */
export function simplifyDebts(
  expenses: Expense[],
  settlements: Settlement[],
): Transfer[] {
  const byCurrency = calculateNetBalances(expenses, settlements);
  const transfers: Transfer[] = [];

  for (const [currency, map] of byCurrency.entries()) {
    const debtors: Array<{ uid: string; amount: number }> = [];
    const creditors: Array<{ uid: string; amount: number }> = [];

    for (const [uid, net] of map.entries()) {
      if (net < 0) debtors.push({ uid, amount: -net });
      else if (net > 0) creditors.push({ uid, amount: net });
    }

    debtors.sort((a, b) => b.amount - a.amount || a.uid.localeCompare(b.uid));
    creditors.sort((a, b) => b.amount - a.amount || a.uid.localeCompare(b.uid));

    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const pay = Math.min(debtors[i].amount, creditors[j].amount);
      if (pay > 0) {
        transfers.push({
          fromUid: debtors[i].uid,
          toUid: creditors[j].uid,
          currency,
          amountCents: pay,
        });
      }
      debtors[i].amount -= pay;
      creditors[j].amount -= pay;
      if (debtors[i].amount === 0) i++;
      if (creditors[j].amount === 0) j++;
    }
  }

  return transfers.sort((a, b) => b.amountCents - a.amountCents);
}

/**
 * Computes the net balance of a single user across all currencies.
 */
export function getUserNetByCurrency(
  uid: string,
  expenses: Expense[],
  settlements: Settlement[],
): Map<CurrencyCode, number> {
  const all = calculateNetBalances(expenses, settlements);
  const out = new Map<CurrencyCode, number>();
  for (const [currency, map] of all.entries()) {
    const val = map.get(uid) ?? 0;
    if (val !== 0) out.set(currency, val);
  }
  return out;
}
