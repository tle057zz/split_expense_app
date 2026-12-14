import assert from "node:assert/strict";
import test from "node:test";
import { emptyBook, normalizeBook, recordHistory } from "../data/store.js";
import { createExpense, reviseExpense, settle, summarize } from "../domain/expenses.js";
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

for (const [scenario, balances, payments, maxPayees] of [
  ["many payers share one creditor", [-101, -50, -1, 152], 3, 1],
  ["equal balances allow several exact matches", [-25, -25, 25, 25], 2, 1],
  ["a single cent forces a split", [-100, -100, 101, 99, 0], 3, 2],
  // Each payer can send four cents to a different creditor and one to the last.
  ["three payers can split evenly across six payments", [-5, -5, -5, 4, 4, 4, 3], 6, 2],
  ["one payer must reach at least three creditors", [-6, -4, 2, 2, 2, 2, 2], 5, 3],
  // Paying 3 of the 4 leaves the other person paying all three creditors, still in four payments.
  ["two equal debts stay at two creditors each", [4, 1, 1, -3, -3], 4, 2],
  // Paying the 6 in one transfer leaves that person paying all three creditors, still in five payments.
  ["three debts stay at two creditors for the busiest payer", [6, 5, 5, -8, -4, -4], 5, 2],
]) {
  test(`minimum payees when ${scenario}`, () => {
    const rows = balances.map((netCents, index) => ({ id: index, name: `P${index}`, netCents }));
    const transfers = settle(rows);
    assert.equal(transfers.length, payments);
    const remaining = [...balances];
    const recipients = rows.map(() => new Set());
    for (const { fromId, toId, cents } of transfers) {
      assert.ok(balances[fromId] < 0 && balances[toId] > 0);
      assert.ok(Number.isSafeInteger(cents) && cents > 0);
      recipients[fromId].add(toId);
      remaining[fromId] += cents;
      remaining[toId] -= cents;
    }
    assert.deepEqual(remaining, balances.map(() => 0));
    assert.equal(Math.max(...recipients.map((people) => people.size)), maxPayees);
    assert.deepEqual(settle([...rows].reverse()), transfers);
  });
}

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
  assert.deepEqual(exact.splitInputs, [
    { memberId: alex.id, value: 500 },
    { memberId: sam.id, value: 400 },
    { memberId: jo.id, value: 100 },
  ]);
});

test("editing an expense keeps its id and replaces the saved detail", () => {
  let group = createGroup("Flat");
  group = addMember(group, "Alex");
  group = addMember(group, "Sam");
  group = addMember(group, "Jo");
  const [alex, sam, jo] = group.members;
  const original = createExpense({
    description: "Lunch",
    amountCents: 3000,
    date: "2026-12-14",
    paidById: alex.id,
    members: group.members,
  });
  assert.equal(original.splitInputs, null);

  const revised = reviseExpense(original, {
    description: "Dinner",
    amountCents: 3000,
    date: "2026-12-15",
    members: group.members,
    split: "percent",
    allocations: [5000, 2500, 2500],
    payers: [
      { memberId: sam.id, cents: 1000 },
      { memberId: jo.id, cents: 2000 },
    ],
  });
  assert.equal(revised.id, original.id);
  assert.equal(revised.description, "Dinner");
  assert.equal(revised.date, "2026-12-15");
  assert.equal(revised.paidByName, "Sam, Jo");
  assert.deepEqual(revised.splitInputs, [
    { memberId: alex.id, value: 5000 },
    { memberId: sam.id, value: 2500 },
    { memberId: jo.id, value: 2500 },
  ]);
  assert.deepEqual(
    revised.shares.map((share) => share.cents),
    [1500, 750, 750],
  );
  assert.throws(
    () =>
      reviseExpense(original, {
        description: "Dinner",
        amountCents: 3000,
        date: "2026-12-15",
        members: group.members,
        split: "amount",
        allocations: [1000, 1000, 500],
        paidById: alex.id,
      }),
    /add up to the expense total/,
  );
});

test("keeps the full activity history, newest first", () => {
  const first = recordHistory(emptyBook(), "Added Parking, paid by Minh", {
    groupName: "Snow",
    at: "2026-12-14T05:00:00.000Z",
  });
  const second = recordHistory(first, "Hid Snow", {
    groupName: "Snow",
    at: "2026-12-14T06:00:00.000Z",
  });
  assert.deepEqual(
    second.history.map((entry) => entry.text),
    ["Hid Snow", "Added Parking, paid by Minh"],
  );
  const loaded = normalizeBook(JSON.parse(JSON.stringify(second)));
  assert.equal(loaded.history.length, 2);
  assert.equal(loaded.history[1].groupName, "Snow");
  assert.equal(loaded.history[1].at, "2026-12-14T05:00:00.000Z");
  assert.deepEqual(normalizeBook({ groups: [] }).history, []);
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

test("settles five mixed expenses with Quan excluded from coffee", () => {
  const { members } = ["Quan", "Trang", "Thanh", "Mai", "Minh"].reduce(
    (group, name) => addMember(group, name), createGroup("Mixed expenses"),
  );
  const [quan, trang, thanh, mai, minh] = members;
  function expense(description, amountCents, payer, split = "equal", allocations) {
    return createExpense({
      description, amountCents, members, split, allocations, date: "2026-12-14",
      payers: [{ memberId: payer.id, cents: amountCents }],
    });
  }
  const expenses = [
    expense("Dinner", 15000, quan),
    expense("Groceries", 10000, trang, "amount", [1000, 2000, 3000, 1500, 2500]),
    expense("Lunch", 8000, thanh, "percent", [1000, 2000, 3000, 1500, 2500]),
    expense("Coffee", 4000, mai, "shares", [0, 1, 1, 1, 1]),
    expense("Parking", 3000, minh),
  ];
  assert.deepEqual(expenses[3].shares.map(({ cents }) => cents), [0, 1000, 1000, 1000, 1000]);
  const rows = summarize(members, expenses);
  assert.deepEqual(rows.map((row) => row.shareCents), [5400, 8200, 10000, 7300, 9100]);
  assert.deepEqual(rows.map((row) => row.netCents), [9600, 1800, -2000, -3300, -6100]);

  const transfers = settle(rows);
  assert.equal(transfers.length, 4);
  assert.equal(transfers.reduce((sum, payment) => sum + payment.cents, 0), 11400);
  const remaining = new Map(rows.map(({ id, netCents }) => [id, netCents]));
  const payees = new Map([thanh, mai, minh].map(({ id }) => [id, new Set()]));
  for (const { fromId, toId, cents } of transfers) {
    assert.ok(cents > 0 && [quan.id, trang.id].includes(toId));
    payees.get(fromId).add(toId);
    remaining.set(fromId, remaining.get(fromId) + cents);
    remaining.set(toId, remaining.get(toId) - cents);
  }
  assert.equal(Math.max(...Array.from(payees.values(), (people) => people.size)), 2);
  assert.deepEqual([...remaining.values()], [0, 0, 0, 0, 0]);
});
