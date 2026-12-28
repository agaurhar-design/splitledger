import type {
  Expense,
  ExpenseComment,
  Group,
  Settlement,
  UserProfile,
} from "./types.ts";

export interface LedgerSnapshot {
  groups: Group[];
  expenses: Expense[];
  settlements: Settlement[];
  comments: ExpenseComment[];
}

const STORAGE_KEY = "splitledger_local_v1";

export function createSeedData(currentUser: UserProfile): LedgerSnapshot {
  const me = {
    uid: currentUser.uid,
    name: currentUser.name,
    email: currentUser.email,
  };
  const rohan = { uid: "demo-rohan", name: "Rohan Mehta", email: "rohan@example.com" };
  const ananya = { uid: "demo-ananya", name: "Ananya Iyer", email: "ananya@example.com" };
  const kabir = { uid: "demo-kabir", name: "Kabir Verma", email: "kabir@example.com" };

  const now = new Date();
  const daysAgo = (n: number) => {
    const d = new Date(now);
    d.setDate(now.getDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const isoAgo = (n: number) => {
    const d = new Date(now);
    d.setDate(now.getDate() - n);
    return d.toISOString();
  };

  const groups: Group[] = [
    {
      id: "grp-flat",
      name: "Indiranagar Flat 3B",
      type: "home",
      currency: "INR",
      simplifyDebts: true,
      memberIds: [me.uid, rohan.uid, ananya.uid],
      members: [me, rohan, ananya],
      createdBy: me.uid,
      createdAt: isoAgo(18),
      updatedAt: isoAgo(1),
    },
    {
      id: "grp-goa",
      name: "North Goa Weekend",
      type: "trip",
      currency: "INR",
      simplifyDebts: true,
      memberIds: [me.uid, rohan.uid, ananya.uid, kabir.uid],
      members: [me, rohan, ananya, kabir],
      createdBy: me.uid,
      createdAt: isoAgo(12),
      updatedAt: isoAgo(2),
    },
  ];

  const expenses: Expense[] = [
    {
      id: "exp-1",
      groupId: "grp-flat",
      description: "March electricity & fiber bill",
      category: "utilities",
      currency: "INR",
      totalCents: 459000,
      paidByUid: me.uid,
      splitType: "equal",
      splits: [
        { uid: me.uid, amountCents: 153000 },
        { uid: rohan.uid, amountCents: 153000 },
        { uid: ananya.uid, amountCents: 153000 },
      ],
      notes: "BESCOM + ACT Fibernet combined invoice",
      date: daysAgo(1),
      createdBy: me.uid,
      createdAt: isoAgo(1),
      updatedAt: isoAgo(1),
    },
    {
      id: "exp-2",
      groupId: "grp-flat",
      description: "Weekly groceries & staples",
      category: "groceries",
      currency: "INR",
      totalCents: 284500,
      paidByUid: rohan.uid,
      splitType: "equal",
      splits: [
        { uid: me.uid, amountCents: 94834 },
        { uid: rohan.uid, amountCents: 94833 },
        { uid: ananya.uid, amountCents: 94833 },
      ],
      date: daysAgo(3),
      createdBy: rohan.uid,
      createdAt: isoAgo(3),
      updatedAt: isoAgo(3),
    },
    {
      id: "exp-3",
      groupId: "grp-goa",
      description: "Vagator beach villa (2 nights)",
      category: "travel",
      currency: "INR",
      totalCents: 1800000,
      paidByUid: me.uid,
      splitType: "equal",
      splits: [
        { uid: me.uid, amountCents: 450000 },
        { uid: rohan.uid, amountCents: 450000 },
        { uid: ananya.uid, amountCents: 450000 },
        { uid: kabir.uid, amountCents: 450000 },
      ],
      date: daysAgo(6),
      createdBy: me.uid,
      createdAt: isoAgo(6),
      updatedAt: isoAgo(6),
    },
    {
      id: "exp-4",
      groupId: "grp-goa",
      description: "Fuel & scooter rentals",
      category: "transport",
      currency: "INR",
      totalCents: 320000,
      paidByUid: ananya.uid,
      splitType: "equal",
      splits: [
        { uid: me.uid, amountCents: 80000 },
        { uid: rohan.uid, amountCents: 80000 },
        { uid: ananya.uid, amountCents: 80000 },
        { uid: kabir.uid, amountCents: 80000 },
      ],
      date: daysAgo(5),
      createdBy: ananya.uid,
      createdAt: isoAgo(5),
      updatedAt: isoAgo(5),
    },
    {
      id: "exp-5",
      groupId: "grp-goa",
      description: "Seafood dinner at Gunpowder",
      category: "dining",
      currency: "INR",
      totalCents: 642000,
      paidByUid: kabir.uid,
      splitType: "shares",
      splits: [
        { uid: me.uid, amountCents: 128400, rawValue: 1 },
        { uid: rohan.uid, amountCents: 128400, rawValue: 1 },
        { uid: ananya.uid, amountCents: 128400, rawValue: 1 },
        { uid: kabir.uid, amountCents: 256800, rawValue: 2 },
      ],
      notes: "Kabir covered extra round of desserts",
      date: daysAgo(4),
      createdBy: kabir.uid,
      createdAt: isoAgo(4),
      updatedAt: isoAgo(4),
    },
  ];

  const settlements: Settlement[] = [
    {
      id: "set-1",
      groupId: "grp-goa",
      fromUid: rohan.uid,
      toUid: me.uid,
      currency: "INR",
      amountCents: 300000,
      method: "upi",
      note: "Partial villa settlement",
      date: daysAgo(2),
      createdBy: rohan.uid,
      createdAt: isoAgo(2),
    },
  ];

  const comments: ExpenseComment[] = [
    {
      id: "cmt-1",
      expenseId: "exp-1",
      groupId: "grp-flat",
      authorUid: rohan.uid,
      authorName: rohan.name,
      body: "Got it, will transfer along with the grocery adjustment.",
      createdAt: isoAgo(1),
    },
  ];

  return { groups, expenses, settlements, comments };
}

export function loadLocalSnapshot(currentUser: UserProfile): LedgerSnapshot {
  if (typeof window === "undefined") {
    return createSeedData(currentUser);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData(currentUser);
      saveLocalSnapshot(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as LedgerSnapshot;
    if (!Array.isArray(parsed.groups) || !Array.isArray(parsed.expenses)) {
      const seed = createSeedData(currentUser);
      saveLocalSnapshot(seed);
      return seed;
    }
    return {
      groups: parsed.groups,
      expenses: parsed.expenses,
      settlements: Array.isArray(parsed.settlements) ? parsed.settlements : [],
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
    };
  } catch {
    return createSeedData(currentUser);
  }
}

export function saveLocalSnapshot(snapshot: LedgerSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
