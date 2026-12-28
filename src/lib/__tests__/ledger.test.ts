import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateDirectTransfers,
  calculateNetBalances,
  calculateSplits,
  simplifyDebts,
} from "../ledger.ts";
import type { Expense, Settlement } from "../types.ts";

describe("calculateSplits", () => {
  it("distributes equal remainder cents deterministically", () => {
    const splits = calculateSplits(10000, "equal", [
      { uid: "a" },
      { uid: "b" },
      { uid: "c" },
    ]);
    assert.deepEqual(
      splits.map((s) => s.amountCents),
      [3334, 3333, 3333],
    );
    assert.equal(
      splits.reduce((sum, s) => sum + s.amountCents, 0),
      10000,
    );
  });

  it("validates exact split sum strictly", () => {
    const ok = calculateSplits(5000, "exact", [
      { uid: "a", value: 2000 },
      { uid: "b", value: 3000 },
    ]);
    assert.equal(ok[0].amountCents, 2000);
    assert.equal(ok[1].amountCents, 3000);

    assert.throws(() =>
      calculateSplits(5000, "exact", [
        { uid: "a", value: 2000 },
        { uid: "b", value: 2500 },
      ]),
    );
  });

  it("allocates percentage splits with largest-remainder rounding", () => {
    const splits = calculateSplits(1000, "percent", [
      { uid: "a", value: 33.33 },
      { uid: "b", value: 33.33 },
      { uid: "c", value: 33.34 },
    ]);
    assert.equal(
      splits.reduce((sum, s) => sum + s.amountCents, 0),
      1000,
    );
  });

  it("allocates shares proportionally", () => {
    const splits = calculateSplits(4000, "shares", [
      { uid: "a", value: 2 },
      { uid: "b", value: 1 },
      { uid: "c", value: 1 },
    ]);
    assert.deepEqual(
      splits.map((s) => s.amountCents),
      [2000, 1000, 1000],
    );
  });

  it("handles adjustment splits accurately", () => {
    const splits = calculateSplits(1000, "adjustment", [
      { uid: "a", value: 200 },
      { uid: "b", value: 0 },
    ]);
    assert.deepEqual(
      splits.map((s) => s.amountCents),
      [600, 400],
    );
  });
});

describe("debt simplification & multi-currency balances", () => {
  it("reduces A -> B -> C chain into a single transfer A -> C", () => {
    const expenses: Expense[] = [
      {
        id: "e1",
        groupId: "g1",
        description: "Dinner",
        category: "dining",
        currency: "INR",
        totalCents: 2000,
        paidByUid: "b",
        splitType: "exact",
        splits: [{ uid: "a", amountCents: 2000 }],
        date: "2026-12-01",
        createdBy: "b",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
      {
        id: "e2",
        groupId: "g1",
        description: "Cab",
        category: "transport",
        currency: "INR",
        totalCents: 2000,
        paidByUid: "c",
        splitType: "exact",
        splits: [{ uid: "b", amountCents: 2000 }],
        date: "2026-12-02",
        createdBy: "c",
        createdAt: "2026-12-02T00:00:00Z",
        updatedAt: "2026-12-02T00:00:00Z",
      },
    ];

    const direct = calculateDirectTransfers(expenses, []);
    assert.equal(direct.length, 2);

    const simplified = simplifyDebts(expenses, []);
    assert.equal(simplified.length, 1);
    assert.deepEqual(simplified[0], {
      fromUid: "a",
      toUid: "c",
      currency: "INR",
      amountCents: 2000,
    });
  });

  it("keeps currencies separate and respects settlements", () => {
    const expenses: Expense[] = [
      {
        id: "e1",
        groupId: "g1",
        description: "Hotel",
        category: "travel",
        currency: "USD",
        totalCents: 10000,
        paidByUid: "a",
        splitType: "equal",
        splits: [
          { uid: "a", amountCents: 5000 },
          { uid: "b", amountCents: 5000 },
        ],
        date: "2026-12-03",
        createdBy: "a",
        createdAt: "2026-12-03T00:00:00Z",
        updatedAt: "2026-12-03T00:00:00Z",
      },
      {
        id: "e2",
        groupId: "g1",
        description: "Snacks",
        category: "groceries",
        currency: "INR",
        totalCents: 50000,
        paidByUid: "b",
        splitType: "equal",
        splits: [
          { uid: "a", amountCents: 25000 },
          { uid: "b", amountCents: 25000 },
        ],
        date: "2026-12-03",
        createdBy: "b",
        createdAt: "2026-12-03T00:00:00Z",
        updatedAt: "2026-12-03T00:00:00Z",
      },
    ];
    const settlements: Settlement[] = [
      {
        id: "s1",
        groupId: "g1",
        fromUid: "b",
        toUid: "a",
        currency: "USD",
        amountCents: 5000,
        method: "bank_transfer",
        date: "2026-12-04",
        createdBy: "b",
        createdAt: "2026-12-04T00:00:00Z",
      },
    ];

    const nets = calculateNetBalances(expenses, settlements);
    assert.equal(nets.get("USD")?.get("a") ?? 0, 0);
    assert.equal(nets.get("USD")?.get("b") ?? 0, 0);
    assert.equal(nets.get("INR")?.get("a"), -25000);
    assert.equal(nets.get("INR")?.get("b"), 25000);
  });
});
