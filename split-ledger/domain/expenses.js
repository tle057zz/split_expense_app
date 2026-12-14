import { splitByWeights, splitEqual } from "./money.js";

function resolvePayers({ payers, paidById, amountCents, members }) {
  const byId = new Map(members.map((member) => [member.id, member]));
  if (Array.isArray(payers) && payers.length > 0) {
    const seen = new Set();
    const resolved = payers.map((payer) => {
      const person = byId.get(payer.memberId);
      if (!person) throw new Error("Choose who paid from the name list");
      if (seen.has(person.id)) throw new Error("Each payer can be listed once");
      seen.add(person.id);
      if (!Number.isInteger(payer.cents) || payer.cents <= 0) {
        throw new Error("Enter how much each payer paid");
      }
      return { memberId: person.id, name: person.name, cents: payer.cents };
    });
    const paid = resolved.reduce((sum, payer) => sum + payer.cents, 0);
    if (paid !== amountCents) {
      throw new Error("Payer amounts must add up to the expense total");
    }
    return resolved;
  }
  const payer = byId.get(paidById);
  if (!payer) throw new Error("Choose who paid from the name list");
  return [{ memberId: payer.id, name: payer.name, cents: amountCents }];
}

function allocateShares({ split = "equal", allocations, members, amountCents }) {
  if (split === "equal") {
    return splitEqual(amountCents, members.length).map((cents, index) => ({
      memberId: members[index].id,
      name: members[index].name,
      cents,
    }));
  }
  if (!Array.isArray(allocations) || allocations.length !== members.length) {
    throw new Error("Enter a split for each person");
  }
  if (split === "amount") {
    if (allocations.some((cents) => !Number.isInteger(cents) || cents < 0)) {
      throw new Error("Enter an amount for each person");
    }
    const shares = allocations.map((cents, index) => ({
      memberId: members[index].id,
      name: members[index].name,
      cents,
    }));
    const total = shares.reduce((sum, share) => sum + share.cents, 0);
    if (total !== amountCents) throw new Error("The split must add up to the expense total");
    return shares;
  }
  if (split === "percent") {
    if (allocations.some((units) => !Number.isInteger(units) || units < 0)) {
      throw new Error("Enter a percentage for each person");
    }
    const total = allocations.reduce((sum, units) => sum + units, 0);
    if (total !== 10000) throw new Error("Percentages must add up to 100");
  } else if (split === "shares") {
    if (allocations.some((units) => !Number.isInteger(units) || units < 0)) {
      throw new Error("Enter a whole number of shares for each person");
    }
    if (allocations.every((units) => units === 0)) {
      throw new Error("Enter a share for at least one person");
    }
  } else {
    throw new Error("Choose how to split the expense");
  }
  return splitByWeights(amountCents, allocations).map((cents, index) => ({
    memberId: members[index].id,
    name: members[index].name,
    cents,
  }));
}

export function createExpense({
  description,
  amountCents,
  date,
  paidById,
  payers,
  members,
  split = "equal",
  allocations,
}) {
  const title = String(description ?? "").trim();
  if (!title) throw new Error("Describe the expense");
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error("Enter an amount greater than zero");
  }
  if (!date) throw new Error("Choose a date");
  if (!Array.isArray(members) || members.length === 0) {
    throw new Error("Add the people in the group before an expense");
  }
  const resolvedPayers = resolvePayers({ payers, paidById, amountCents, members });
  const shares = allocateShares({ split, allocations, members, amountCents });
  const splitInputs =
    split === "equal"
      ? null
      : members.map((member, index) => ({
          memberId: member.id,
          value: allocations[index],
        }));
  return {
    id: crypto.randomUUID(),
    description: title,
    amountCents,
    date,
    split,
    splitInputs,
    payers: resolvedPayers,
    paidById: resolvedPayers[0].memberId,
    paidByName: resolvedPayers.map((payer) => payer.name).join(", "),
    shares,
  };
}

export function reviseExpense(expense, fields) {
  if (!expense?.id) throw new Error("Choose an expense to edit");
  return { ...createExpense(fields), id: expense.id };
}

export function summarize(members, expenses) {
  const rows = new Map();
  const ensure = (id, name) => {
    if (!rows.has(id)) rows.set(id, { id, name, paidCents: 0, shareCents: 0 });
    return rows.get(id);
  };

  for (const member of members) ensure(member.id, member.name);
  for (const expense of expenses) {
    const payers =
      Array.isArray(expense.payers) && expense.payers.length > 0
        ? expense.payers
        : [{ memberId: expense.paidById, name: expense.paidByName, cents: expense.amountCents }];
    for (const payer of payers) {
      ensure(payer.memberId, payer.name).paidCents += payer.cents;
    }
    for (const share of expense.shares) {
      ensure(share.memberId, share.name).shareCents += share.cents;
    }
  }

  return [...rows.values()].map((row) => ({
    ...row,
    netCents: row.paidCents - row.shareCents,
  }));
}

function comparePeople(a, b) {
  return a.name.localeCompare(b.name) || String(a.id).localeCompare(String(b.id));
}

function transferKey(transfers) {
  return transfers
    .map((transfer) => `${transfer.fromName}\0${transfer.toName}\0${String(transfer.cents).padStart(9, "0")}`)
    .sort()
    .join("\n");
}

function paymentLoad(transfers) {
  const payees = new Map();
  for (const transfer of transfers) {
    if (!payees.has(transfer.fromId)) payees.set(transfer.fromId, new Set());
    payees.get(transfer.fromId).add(transfer.toId);
  }
  let mostPeople = 0;
  let totalPeople = 0;
  for (const people of payees.values()) {
    mostPeople = Math.max(mostPeople, people.size);
    totalPeople += people.size;
  }
  return [transfers.length, mostPeople, totalPeople];
}

function betterSettlement(candidate, current) {
  const left = paymentLoad(candidate);
  const right = paymentLoad(current);
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return left[index] < right[index];
  }
  return transferKey(candidate) < transferKey(current);
}

function greedySettle(debtors, creditors) {
  const owed = creditors.map((person) => ({ ...person })).sort((a, b) => b.cents - a.cents || comparePeople(a, b));
  const owing = debtors.map((person) => ({ ...person })).sort((a, b) => b.cents - a.cents || comparePeople(a, b));
  const transfers = [];
  let debtorIndex = 0;
  let creditorIndex = 0;
  while (debtorIndex < owing.length && creditorIndex < owed.length) {
    const debtor = owing[debtorIndex];
    const creditor = owed[creditorIndex];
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
  return transfers.sort((a, b) => a.fromName.localeCompare(b.fromName) || a.toName.localeCompare(b.toName) || a.cents - b.cents);
}

// Fewest payments that clear every balance. Among those, each person pays as few others as possible.
function fewestPayments(debtors, creditors) {
  const owing = debtors.map((person) => ({ ...person }));
  const owed = creditors.map((person) => ({ ...person }));
  let best = null;
  const current = [];

  const search = () => {
    const openDebtors = owing.filter((person) => person.cents > 0);
    const openCreditors = owed.filter((person) => person.cents > 0);
    if (openDebtors.length === 0 && openCreditors.length === 0) {
      if (!best || betterSettlement(current, best)) best = current.map((transfer) => ({ ...transfer }));
      return;
    }
    const remaining = current.length + Math.max(openDebtors.length, openCreditors.length);
    if (best && remaining > best.length) return;

    openDebtors.sort((a, b) => b.cents - a.cents || comparePeople(a, b));
    const debtor = openDebtors[0];
    const exact = openCreditors.filter((person) => person.cents === debtor.cents);
    const candidates = (exact.length > 0 ? exact : openCreditors)
      .slice()
      .sort((a, b) => Number(b.cents >= debtor.cents) - Number(a.cents >= debtor.cents) || b.cents - a.cents || comparePeople(a, b));

    for (const creditor of candidates) {
      const cents = Math.min(debtor.cents, creditor.cents);
      debtor.cents -= cents;
      creditor.cents -= cents;
      current.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        cents,
      });
      search();
      current.pop();
      debtor.cents += cents;
      creditor.cents += cents;
    }
  };

  search();
  return (best ?? greedySettle(owing, owed)).sort(
    (a, b) => a.fromName.localeCompare(b.fromName) || a.toName.localeCompare(b.toName) || a.cents - b.cents,
  );
}

export function settle(rows) {
  const debtors = [];
  const creditors = [];
  for (const row of rows) {
    if (row.netCents < 0) debtors.push({ id: row.id, name: row.name, cents: -row.netCents });
    else if (row.netCents > 0) creditors.push({ id: row.id, name: row.name, cents: row.netCents });
  }
  if (debtors.length === 0 || creditors.length === 0) return [];
  if (debtors.length + creditors.length > 12) return greedySettle(debtors, creditors);
  return fewestPayments(debtors, creditors);
}
