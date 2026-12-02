import { splitEqual } from "./money.js";

export function createExpense({ description, amountCents, date, paidById, members }) {
  const title = String(description ?? "").trim();
  if (!title) throw new Error("Describe the expense");
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error("Enter an amount greater than zero");
  }
  if (!date) throw new Error("Choose a date");
  if (!Array.isArray(members) || members.length === 0) {
    throw new Error("Add the people in the group before an expense");
  }
  const payer = members.find((member) => member.id === paidById);
  if (!payer) throw new Error("Choose who paid from the name list");

  const shares = splitEqual(amountCents, members.length).map((cents, index) => ({
    memberId: members[index].id,
    name: members[index].name,
    cents,
  }));

  return {
    id: crypto.randomUUID(),
    description: title,
    amountCents,
    date,
    paidById: payer.id,
    paidByName: payer.name,
    shares,
  };
}

export function summarize(members, expenses) {
  const rows = new Map();
  const ensure = (id, name) => {
    if (!rows.has(id)) rows.set(id, { id, name, paidCents: 0, shareCents: 0 });
    return rows.get(id);
  };

  for (const member of members) ensure(member.id, member.name);
  for (const expense of expenses) {
    ensure(expense.paidById, expense.paidByName).paidCents += expense.amountCents;
    for (const share of expense.shares) {
      ensure(share.memberId, share.name).shareCents += share.cents;
    }
  }

  return [...rows.values()].map((row) => ({
    ...row,
    netCents: row.paidCents - row.shareCents,
  }));
}

export function settle(rows) {
  const creditors = rows
    .filter((row) => row.netCents > 0)
    .map((row) => ({ id: row.id, name: row.name, cents: row.netCents }))
    .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
  const debtors = rows
    .filter((row) => row.netCents < 0)
    .map((row) => ({ id: row.id, name: row.name, cents: -row.netCents }))
    .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));

  const transfers = [];
  let debtorIndex = 0;
  let creditorIndex = 0;
  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const cents = Math.min(debtor.cents, creditor.cents);
    if (cents > 0) {
      transfers.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        cents,
      });
    }
    debtor.cents -= cents;
    creditor.cents -= cents;
    if (debtor.cents === 0) debtorIndex += 1;
    if (creditor.cents === 0) creditorIndex += 1;
  }
  return transfers;
}
