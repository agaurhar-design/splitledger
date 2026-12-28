export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP" | "AED" | "JPY";

export type GroupType = "trip" | "home" | "couple" | "other";

export type SplitType = "equal" | "exact" | "percent" | "shares" | "adjustment";

export type ExpenseCategory =
  | "general"
  | "dining"
  | "groceries"
  | "rent"
  | "utilities"
  | "travel"
  | "transport"
  | "entertainment"
  | "shopping"
  | "health";

export interface MemberProfile {
  uid: string;
  name: string;
  email: string;
  photoURL?: string | null;
}

export interface UserProfile extends MemberProfile {
  defaultCurrency: CurrencyCode;
  createdAt: string;
}

export interface Group {
  id: string;
  name: string;
  type: GroupType;
  currency: CurrencyCode;
  simplifyDebts: boolean;
  memberIds: string[];
  members: MemberProfile[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseSplit {
  uid: string;
  /** Final calculated share owed by this user in integer minor units (cents/paise). */
  amountCents: number;
  /** Input value used by percent/shares/adjustment split modes (optional metadata). */
  rawValue?: number;
}

export interface Expense {
  id: string;
  groupId: string;
  description: string;
  category: ExpenseCategory;
  currency: CurrencyCode;
  /** Total expense amount in integer minor units (cents/paise). */
  totalCents: number;
  paidByUid: string;
  splitType: SplitType;
  splits: ExpenseSplit[];
  notes?: string;
  date: string; // YYYY-MM-DD
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type SettlementMethod = "cash" | "upi" | "bank_transfer" | "card" | "other";

export interface Settlement {
  id: string;
  groupId: string;
  fromUid: string;
  toUid: string;
  currency: CurrencyCode;
  amountCents: number;
  method: SettlementMethod;
  note?: string;
  date: string; // YYYY-MM-DD
  createdBy: string;
  createdAt: string;
}

export interface ExpenseComment {
  id: string;
  expenseId: string;
  groupId: string;
  authorUid: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface Transfer {
  fromUid: string;
  toUid: string;
  currency: CurrencyCode;
  amountCents: number;
}

export interface MemberBalance {
  uid: string;
  currency: CurrencyCode;
  /** Positive means this user is owed money; negative means this user owes money. */
  netCents: number;
}
