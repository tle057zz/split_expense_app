import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBook } from "../data/store.js";
import { createExpense, settle, summarize } from "../domain/expenses.js";
import { addGroup, addMember, createGroup, hideGroupView, showGroup } from "../domain/groups.js";
import { formatCents, parseAmountToCents, splitByWeights, splitEqual } from "../domain/money.js";

test("parses dollar input into cents and rejects bad amounts", () => {
  assert.equal(parseAmountToCents("12"), 1200);
  assert.equal(parseAmountToCents("12.5"), 1250);
  assert.equal(parseAmountToCents("12.50"), 1250);
  assert.equal(parseAmountToCents("0"), null);
  assert.equal(parseAmountToCents("12.345"), null);
  assert.equal(parseAmountToCents("-4"), null);
  assert.equal(formatCents(1250), "$12.50");
});

test("splits an amount that does not divide evenly and keeps the total", () => {
  const shares = splitEqual(1000, 3);
  assert.deepEqual(shares, [334, 333, 333]);
  assert.equal(shares.reduce((sum, cents) => sum + cents, 0), 1000);
});

test("one person adds names, an expense, and who paid", () => {
  let group = createGroup("Flat");
  group = addMember(group, "Alex");
  group = addMember(group, "Sam");
  group = addMember(group, "Jo");
  assert.throws(() => addMember(group, "sam"), /already/);

  const expense = createExpense({
    description: "Groceries",
    amountCents: 1000,
    date: "2026-11-28",
    paidById: group.members[0].id,
    members: group.members,
  });

  assert.equal(expense.paidByName, "Alex");
  assert.equal(expense.shares.reduce((sum, share) => sum + share.cents, 0), 1000);
  assert.throws(
    () =>
      createExpense({
        description: "Dinner",
        amountCents: 2000,
        date: "2026-11-28",
        paidById: "missing",
        members: group.members,
      }),
    /name list/,
  );

  const summary = summarize(group.members, [expense]);
  const alex = summary.find((row) => row.name === "Alex");
  assert.equal(alex.paidCents, 1000);
  assert.equal(alex.shareCents, 334);
  assert.equal(alex.netCents, 666);

  const transfers = settle(summary);
  assert.deepEqual(
    transfers.map((transfer) => [transfer.fromName, transfer.toName, transfer.cents]),
    [
      ["Jo", "Alex", 333],
      ["Sam", "Alex", 333],
    ],
  );
  assert.equal(
    transfers.reduce((sum, transfer) => sum + transfer.cents, 0),
    alex.netCents,
  );
});

test("settles with the fewest payments, and each person pays as few others as possible", () => {
  const rows = [
    { id: "alex", name: "Alex", netCents: 4000 },
    { id: "sam", name: "Sam", netCents: 2000 },
    { id: "jo", name: "Jo", netCents: -3000 },
    { id: "mai", name: "Mai", netCents: -2000 },
    { id: "lee", name: "Lee", netCents: -1000 },
  ];
  const transfers = settle(rows);
  assert.deepEqual(
    transfers.map((transfer) => [transfer.fromName, transfer.toName, transfer.cents]),
    [
      ["Jo", "Alex", 3000],
      ["Lee", "Alex", 1000],
      ["Mai", "Sam", 2000],
    ],
  );

  const payees = new Map();
  for (const transfer of transfers) {
    payees.set(transfer.fromName, (payees.get(transfer.fromName) ?? 0) + 1);
  }
  assert.deepEqual([...payees.values()], [1, 1, 1]);
});

function minimumTransferCount(balances) {
  const n = balances.length;
  const sum = new Array(1 << n).fill(0);
  for (let mask = 1; mask < 1 << n; mask += 1) {
    const bit = mask & -mask;
    const index = 31 - Math.clz32(bit);
    sum[mask] = sum[mask ^ bit] + balances[index];
  }
  const parts = new Array(1 << n).fill(-1);
  parts[0] = 0;
  const full = (1 << n) - 1;
  for (let mask = 0; mask < 1 << n; mask += 1) {
    if (parts[mask] < 0) continue;
    const remaining = full ^ mask;
    for (let sub = remaining; sub > 0; sub = (sub - 1) & remaining) {
      if (sum[sub] !== 0) continue;
      const next = mask | sub;
      if (parts[mask] + 1 > parts[next]) parts[next] = parts[mask] + 1;
    }
  }
  return n - parts[full];
}

test("the payment count matches the shortest settlement on mixed balances", () => {
  const samples = [
    [50, 50, -60, -40],
    [11, 7, -5, -4, -9],
    [40, 20, 10, -30, -25, -15],
    [8, 8, 8, -6, -6, -6, -6],
    [100, 1, -50, -30, -21],
  ];
  for (const balances of samples) {
    const rows = balances.map((netCents, index) => ({
      id: `p${index}`,
      name: `P${index}`,
      netCents,
    }));
    const transfers = settle(rows);
    assert.equal(transfers.length, minimumTransferCount(balances));
    const cleared = new Map(rows.map((row) => [row.id, row.netCents]));
    for (const transfer of transfers) {
      cleared.set(transfer.fromId, cleared.get(transfer.fromId) + transfer.cents);
      cleared.set(transfer.toId, cleared.get(transfer.toId) - transfer.cents);
    }
    assert.deepEqual([...cleared.values()], balances.map(() => 0));
  }
});

test("limits each payer to two payees when minimum-payment plans tie", () => {
  const rows = [
    { id: "alex", name: "Alex", netCents: 900 },
    { id: "sam", name: "Sam", netCents: 400 },
    { id: "jo", name: "Jo", netCents: 200 },
    { id: "mai", name: "Mai", netCents: -800 },
    { id: "lee", name: "Lee", netCents: -700 },
  ];

  // If Mai pays Alex alone, Lee must pay three people in the same four transfers.
  const transfers = settle(rows);
  assert.equal(transfers.length, 4);
  const payees = new Map([["mai", new Set()], ["lee", new Set()]]);
  const remaining = new Map(rows.map(({ id, netCents }) => [id, netCents]));
  for (const { fromId, toId, cents } of transfers) {
    assert.ok(cents > 0);
    payees.get(fromId).add(toId);
    remaining.set(fromId, remaining.get(fromId) + cents);
    remaining.set(toId, remaining.get(toId) - cents);
  }
  assert.deepEqual([...payees.values()].map((people) => people.size), [2, 2]);
  assert.deepEqual([...remaining.values()], [0, 0, 0, 0, 0]);
});

test("pays every creditor when one person owes it all and skips zero balances", () => {
  const rows = [
    { id: "alex", name: "Alex", netCents: 301 },
    { id: "sam", name: "Sam", netCents: 200 },
    { id: "jo", name: "Jo", netCents: 0 },
    { id: "mai", name: "Mai", netCents: -501 },
  ];

  assert.deepEqual(
    settle(rows).map(({ fromId, toId, cents }) => [fromId, toId, cents]),
    [["mai", "alex", 301], ["mai", "sam", 200]],
  );
});

test("offsets equal payments so nobody still owes", () => {
  let group = createGroup("Flat");
  group = addMember(group, "Alex");
  group = addMember(group, "Sam");
  const alexPaid = createExpense({
    description: "Lunch",
    amountCents: 1000,
    date: "2026-11-28",
    paidById: group.members[0].id,
    members: group.members,
  });
  const samPaid = createExpense({
    description: "Dinner",
    amountCents: 1000,
    date: "2026-11-28",
    paidById: group.members[1].id,
    members: group.members,
  });
  assert.deepEqual(settle(summarize(group.members, [alexPaid, samPaid])), []);
});

test("splits by amount, percent, and shares, and accepts several payers", () => {
  let group = createGroup("Flat");
  group = addMember(group, "Alex");
  group = addMember(group, "Sam");
  group = addMember(group, "Jo");
  const [alex, sam, jo] = group.members;

  assert.throws(
    () =>
      createExpense({
        description: "Rent",
        amountCents: 1000,
        date: "2026-11-28",
        members: group.members,
        split: "amount",
        allocations: [500, 400, 0],
        payers: [{ memberId: alex.id, cents: 1000 }],
      }),
    /add up to the expense total/,
  );

  const exact = createExpense({
    description: "Rent",
    amountCents: 1000,
    date: "2026-11-28",
    members: group.members,
    split: "amount",
    allocations: [500, 400, 100],
    payers: [
      { memberId: alex.id, cents: 600 },
      { memberId: sam.id, cents: 400 },
    ],
  });
  assert.deepEqual(exact.shares.map((share) => share.cents), [500, 400, 100]);
  assert.equal(exact.payers.reduce((sum, payer) => sum + payer.cents, 0), 1000);

  const first = createExpense({
    description: "Taxi",
    amountCents: 1000,
    date: "2026-11-28",
    members: group.members,
    split: "percent",
    allocations: [3333, 3333, 3334],
    paidById: alex.id,
  });
  const second = createExpense({
    description: "Taxi",
    amountCents: 1000,
    date: "2026-11-28",
    members: group.members,
    split: "percent",
    allocations: [3333, 3333, 3334],
    paidById: alex.id,
  });
  assert.deepEqual(
    first.shares.map((share) => share.cents),
    second.shares.map((share) => share.cents),
  );
  assert.equal(first.shares.reduce((sum, share) => sum + share.cents, 0), 1000);
  assert.throws(
    () =>
      createExpense({
        description: "Taxi",
        amountCents: 1000,
        date: "2026-11-28",
        members: group.members,
        split: "percent",
        allocations: [5000, 4000, 0],
        paidById: alex.id,
      }),
    /100/,
  );

  const weighted = splitByWeights(1000, [1, 1, 2]);
  assert.deepEqual(weighted, [250, 250, 500]);
  const byShares = createExpense({
    description: "House",
    amountCents: 1000,
    date: "2026-11-28",
    members: group.members,
    split: "shares",
    allocations: [1, 1, 2],
    payers: [
      { memberId: alex.id, cents: 600 },
      { memberId: jo.id, cents: 400 },
    ],
  });
  assert.deepEqual(byShares.shares.map((share) => share.cents), [250, 250, 500]);

  const summary = summarize(group.members, [exact]);
  assert.equal(summary.find((row) => row.id === alex.id).paidCents, 600);
  assert.equal(summary.find((row) => row.id === sam.id).paidCents, 400);
  assert.equal(summary.find((row) => row.id === jo.id).paidCents, 0);
});

test("keeps an older single group and separates new groups", () => {
  const loaded = normalizeBook({
    group: { id: "flat", name: "Flat 4", members: [{ id: "a", name: "Alex" }] },
    expenses: [{ id: "e1", description: "Groceries" }],
  });
  assert.equal(loaded.groups.length, 1);
  assert.equal(loaded.groups[0].expenses[0].description, "Groceries");
  assert.equal(loaded.viewHidden, false);

  const withTrip = addGroup(loaded, "Trip");
  assert.equal(withTrip.groups.length, 2);
  assert.equal(withTrip.groups[1].expenses.length, 0);
  assert.equal(withTrip.activeGroupId, withTrip.groups[1].id);
  assert.throws(() => addGroup(withTrip, "trip"), /already/);

  const hidden = hideGroupView(withTrip);
  assert.equal(hidden.viewHidden, true);
  const shown = showGroup(hidden, "flat");
  assert.equal(shown.viewHidden, false);
  assert.equal(shown.activeGroupId, "flat");
});
