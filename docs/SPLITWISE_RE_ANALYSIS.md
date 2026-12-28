# Splitwise Clean-Room Reverse-Engineering Analysis

This document records the evidence-based behavioral and architectural specification derived from publicly documented Splitwise behavior and system-design literature, implemented cleanly in **SplitLedger** without proprietary assets or source code.

## 1. Core Domain Model

| Entity | Key Fields | Purpose |
| :--- | :--- | :--- |
| `users/{uid}` | `uid`, `name`, `email`, `photoURL`, `defaultCurrency`, `createdAt` | Authenticated identity & preferences |
| `groups/{groupId}` | `name`, `type`, `currency`, `simplifyDebts`, `memberIds[]`, `members[]` | Shared context (trip, home, couple, other) |
| `expenses/{expenseId}` | `groupId`, `description`, `category`, `currency`, `totalCents`, `paidByUid`, `splitType`, `splits[]`, `date` | Immutable-intent ledger event stored in integer minor units |
| `settlements/{settlementId}` | `groupId`, `fromUid`, `toUid`, `currency`, `amountCents`, `method`, `date` | Recorded payment reducing debt between two users |
| `comments/{commentId}` | `expenseId`, `groupId`, `authorUid`, `authorName`, `body`, `createdAt` | Threaded accountability notes on an expense |

## 2. Split Strategies (Integer Minor-Unit Invariant)

Every split stores values in integer minor units (cents/paise) to eliminate IEEE-754 floating-point drift.

1. **Equal**: Base quotient `floor(total / n)` with deterministic remainder distribution (`+1` to first `total % n` participants).
2. **Exact**: Strict equality check `sum(exact) === total`.
3. **Percentage**: Validates `sum(pct) === 100%` (tolerance `±0.01`) and distributes via largest-remainder (Hamilton) method.
4. **Shares**: Proportional weight distribution via largest-remainder method.
5. **Adjustment**: Applies `±` offsets first, then divides the remaining balance equally with deterministic remainder distribution.

## 3. Debt Simplification Algorithm

When **Simplify Debts** is enabled for a group:
1. Compute net balance per member per currency: `net = paid − owed ± settlements`.
2. Partition into debtors (`net < 0`) and creditors (`net > 0`).
3. Greedily match the largest debtor with the largest creditor (`transfer = min(|debtor|, creditor)`), preserving every member's exact net balance while minimizing total transactions (e.g., `A → B → C` collapses to `A → C`).

## 4. Multi-Currency Discipline

Balances are strictly keyed by `CurrencyCode` (`INR`, `USD`, `EUR`, `GBP`, `AED`, `JPY`). The ledger never silently sums different currencies together without explicit conversion.

## 5. Core User Flows

- **Overview / Dashboard**: Total net balance per currency, who owes you vs. who you owe, quick actions (`Add expense`, `Settle up`), and recent ledger feed.
- **Groups**: Create/switch groups, invite/add members, toggle `Simplify debts`, inspect exact vs. simplified transfers, export RFC-4180 CSV.
- **Friends**: Aggregated 1-to-1 net balances across all shared groups.
- **Activity**: Chronological audit feed of expenses, settlements, and comments with expandable details.
- **Auth & Persistence**: Live Firebase Auth (Google Sign-In + Email/Password) and Cloud Firestore real-time sync when configured; seamless local workspace fallback for instant zero-config preview.
