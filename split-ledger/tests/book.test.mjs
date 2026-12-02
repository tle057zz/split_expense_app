import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBook } from "../data/store.js";
import { createExpense, settle, summarize } from "../domain/expenses.js";
import { addGroup, addMember, createGroup, hideGroupView, showGroup } from "../domain/groups.js";
import { formatCents, parseAmountToCents, splitEqual } from "../domain/money.js";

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
