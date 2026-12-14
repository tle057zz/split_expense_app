import { saveBook, loadBook, recordHistory } from "../data/store.js?v=2";
import { createExpense, reviseExpense, settle, summarize } from "../domain/expenses.js?v=3";
import {
  addGroup,
  addMember,
  hideGroupView,
  removeMember,
  renameGroup,
  showGroup,
} from "../domain/groups.js";
import { formatCents, parseAmountToCents, parseCents, parsePercent, parseShare } from "../domain/money.js";

const app = document.querySelector("#app");
const status = document.querySelector("#status");
const shell = document.querySelector("#shell");
const sidebar = document.querySelector("#sidebar");
const pageTitle = document.querySelector("#page-title");
const headerTools = document.querySelector("#header-tools");
let book = loadBook();
saveBook(book);
let pending = null;
let pane = "book";
let historyOpen = false;
let editingExpenseId = null;

document.querySelector("#nav-groups").addEventListener("click", () => {
  pane = "groups";
  applyPane();
});
document.querySelector("#nav-book").addEventListener("click", () => {
  pane = "book";
  applyPane();
});

function applyPane() {
  shell.classList.toggle("pane-groups", pane === "groups");
  shell.classList.toggle("pane-book", pane === "book");
  document.querySelector("#nav-groups").toggleAttribute("aria-current", pane === "groups");
  document.querySelector("#nav-book").toggleAttribute("aria-current", pane === "book");
  if (pane === "groups") document.querySelector("#nav-groups").setAttribute("aria-current", "page");
  if (pane === "book") document.querySelector("#nav-book").setAttribute("aria-current", "page");
}

function askConfirm({ title, body, confirmLabel }) {
  const dialog = document.querySelector("#confirm");
  dialog.querySelector("#confirm-title").textContent = title;
  dialog.querySelector("#confirm-body").textContent = body;
  dialog.querySelector("#confirm-accept").textContent = confirmLabel;
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm"), { once: true });
  });
}

function avatar(name) {
  const el = document.createElement("span");
  el.className = "avatar";
  el.dataset.tone = String([...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5);
  el.setAttribute("aria-hidden", "true");
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
  el.dataset.letters = String(letters.length);
  el.textContent = letters;
  return el;
}

function activeGroup() {
  return book.groups.find((group) => group.id === book.activeGroupId) ?? null;
}

function replaceActive(group) {
  book = {
    ...book,
    groups: book.groups.map((item) => (item.id === group.id ? group : item)),
  };
}

function prefersStill() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function setStatus(text) {
  status.textContent = text;
  status.classList.remove("showing");
  if (!text) return;
  void status.offsetWidth;
  status.classList.add("showing");
}

function changedMemberIds(before, after) {
  return after
    .filter((row) => {
      const previous = before.find((item) => item.id === row.id);
      return (
        !previous ||
        previous.paidCents !== row.paidCents ||
        previous.shareCents !== row.shareCents
      );
    })
    .map((row) => row.id);
}

function afterLeave(item, done) {
  if (prefersStill()) {
    done();
    return;
  }
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    done();
  };
  item.classList.add("leaving");
  item.addEventListener("animationend", finish);
  setTimeout(finish, 220);
}

function markInvalid(control) {
  control.classList.remove("invalid");
  void control.offsetWidth;
  control.classList.add("invalid");
  control.focus();
}

function field(labelText, control) {
  const label = document.createElement("label");
  label.append(labelText, control);
  return label;
}

function input(options) {
  const node = document.createElement("input");
  Object.assign(node, options);
  return node;
}

function button(text, className, onClick) {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = text;
  if (className) node.className = className;
  node.addEventListener("click", onClick);
  return node;
}

function message(text) {
  const node = document.createElement("p");
  node.className = "error";
  node.setAttribute("role", "alert");
  node.textContent = text;
  return node;
}

function render() {
  const effect = pending;
  pending = null;
  if (effect?.status) {
    book = recordHistory(book, effect.status, { groupName: activeGroup()?.name ?? "" });
    saveBook(book);
  }
  const group = activeGroup();
  if (editingExpenseId && !group?.expenses?.some((expense) => expense.id === editingExpenseId)) {
    editingExpenseId = null;
  }
  pageTitle.textContent = group ? group.name : "Group book";
  sidebar.replaceChildren(renderSidebar(effect));
  headerTools.replaceChildren();
  const historyButton = button(historyOpen ? "Hide history" : "History", historyOpen ? "primary" : "", () => {
    historyOpen = !historyOpen;
    render();
  });
  historyButton.setAttribute("aria-expanded", historyOpen ? "true" : "false");
  headerTools.append(historyButton);
  if (group && !book.viewHidden) {
    headerTools.append(
      button("Hide group", "", () => {
        const name = activeGroup().name;
        book = hideGroupView(book);
        saveBook(book);
        pending = { status: `Hid ${name}` };
        render();
      }),
    );
  }
  app.replaceChildren();
  if (historyOpen) app.append(renderHistory());
  if (!group) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "Create a group in the list, then add the people in it.";
    app.append(empty);
  } else if (book.viewHidden) {
    const note = document.createElement("p");
    note.className = "hint";
    note.textContent = `${group.name} is hidden. Choose it under Groups to show it.`;
    app.append(note);
  } else {
    const layout = document.createElement("div");
    layout.id = "group-view";
    layout.className = effect?.shown ? "layout view-arrive" : "layout";
    const columns = document.createElement("div");
    columns.className = "columns";
    columns.append(renderGroup(effect), renderExpenses(effect));
    layout.append(renderOverview(effect), columns);
    app.append(layout);
  }
  if (effect?.arrivedId) {
    for (const node of shell.querySelectorAll(`[data-mark="${effect.arrivedId}"]`)) {
      node.classList.add("just-arrived");
    }
  }
  if (effect?.savedGroup) shell.querySelector("#group-name")?.classList.add("just-saved");
  for (const id of effect?.changedIds ?? []) {
    shell.querySelector(`[data-summary="${id}"]`)?.classList.add("just-changed");
  }
  if (effect?.status) setStatus(effect.status);
  applyPane();
  shell.querySelector(`[data-focus="${effect?.focus ?? ""}"]`)?.focus();
}

function formatWhen(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function renderHistory() {
  const card = document.createElement("section");
  card.className = "finance-card history-card";
  const title = document.createElement("h2");
  title.textContent = "History";
  card.append(title);
  const entries = book.history ?? [];
  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No activity yet.";
    card.append(empty);
    return card;
  }
  const list = document.createElement("ul");
  list.className = "history-list";
  for (const entry of entries) {
    const item = document.createElement("li");
    const text = document.createElement("p");
    text.className = "history-text";
    text.textContent = entry.text;
    const meta = document.createElement("p");
    meta.className = "meta";
    meta.textContent = [entry.groupName, formatWhen(entry.at)].filter(Boolean).join(" · ");
    item.append(text, meta);
    list.append(item);
  }
  card.append(list);
  return card;
}

function renderSidebar(effect) {
  const wrap = document.createDocumentFragment();
  const brand = document.createElement("p");
  brand.className = "sidebar-brand";
  brand.textContent = "SplitFlow";
  const heading = document.createElement("h2");
  heading.textContent = "Groups";
  const list = document.createElement("div");
  list.className = "group-list";
  for (const group of book.groups) {
    const selected = group.id === book.activeGroupId;
    const open = selected && !book.viewHidden;
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "group-link";
    if (selected && book.viewHidden) tab.classList.add("view-hidden");
    if (open) tab.setAttribute("aria-current", "page");
    tab.setAttribute("aria-expanded", open ? "true" : "false");
    const label = document.createElement("span");
    label.className = "group-link-name";
    label.textContent = group.name;
    const count = document.createElement("span");
    count.className = "muted-text";
    count.textContent = String(group.members.length);
    tab.append(avatar(group.name), label, count);
    tab.addEventListener("click", () => {
      if (open) {
        book = hideGroupView(book);
        pending = { status: `Hid ${group.name}` };
      } else {
        book = showGroup(book, group.id);
        pane = "book";
        pending = { status: `Showing ${group.name}`, shown: true };
      }
      saveBook(book);
      render();
    });
    list.append(tab);
  }
  const name = input({ type: "text", placeholder: "Trip, couple, house", autocomplete: "off" });
  if (effect?.focus === "new-group") name.dataset.focus = "new-group";
  const errorSlot = document.createElement("div");
  const create = button("Create group", "primary", () => {
    try {
      const title = name.value.trim();
      book = addGroup(book, name.value);
      saveBook(book);
      pane = "book";
      pending = { status: `Opened ${title}`, focus: "person", shown: true };
      render();
    } catch (error) {
      errorSlot.replaceChildren(message(error.message));
      markInvalid(name);
      setStatus("");
    }
  });
  name.addEventListener("keydown", (event) => {
    if (event.key === "Enter") create.click();
  });
  const row = document.createElement("div");
  row.className = "row";
  row.append(field("New group", name), create);
  const creator = document.createElement("div");
  creator.className = "new-group";
  creator.append(row, errorSlot);
  if (book.groups.length === 0) {
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = "Create a group, then add the people in it.";
    creator.append(hint);
  }
  wrap.append(brand, heading, list, creator);
  return wrap;
}

function renderGroup(effect) {
  const group = activeGroup();
  const section = document.createElement("section");
  section.className = "finance-card";
  const title = document.createElement("h2");
  title.textContent = "People";
  section.append(title);

  const name = input({
    id: "group-name",
    type: "text",
    value: group?.name ?? "",
    placeholder: "Flat 4, trip, couple",
    autocomplete: "off",
  });
  if (effect?.focus === "group") name.dataset.focus = "group";
  const groupError = document.createElement("div");
  const saveName = button("Rename", "", () => {
    try {
      const nextName = name.value.trim();
      replaceActive(renameGroup(group, name.value));
      saveBook(book);
      pending = {
        status: `Renamed the group to ${nextName}`,
        focus: "group",
        savedGroup: true,
      };
      render();
    } catch (error) {
      groupError.replaceChildren(message(error.message));
      markInvalid(name);
      setStatus("");
    }
  });
  const nameRow = document.createElement("div");
  nameRow.className = "row";
  nameRow.append(field("Group name", name), saveName);
  section.append(nameRow, groupError);

  const person = input({ type: "text", placeholder: "Alex", autocomplete: "off" });
  if (effect?.focus === "person") person.dataset.focus = "person";
  const add = button("Add name", "primary", () => {
    try {
      replaceActive(addMember(group, person.value));
      const added = activeGroup().members.at(-1);
      saveBook(book);
      pending = { status: `Added ${added.name}`, focus: "person", arrivedId: added.id };
      render();
    } catch (error) {
      nameError.replaceChildren(message(error.message));
      markInvalid(person);
      setStatus("");
    }
  });
  person.addEventListener("keydown", (event) => {
    if (event.key === "Enter") add.click();
  });
  const personRow = document.createElement("div");
  personRow.className = "row";
  personRow.append(field("Name", person), add);
  const nameError = document.createElement("div");
  section.append(personRow, nameError);

  const list = document.createElement("ul");
  if (group.members.length === 0) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No names yet.";
    section.append(empty);
  }
  for (const member of group.members) {
    const item = document.createElement("li");
    item.dataset.mark = member.id;
    const label = document.createElement("span");
    label.className = "person-line";
    const who = document.createElement("span");
    who.textContent = member.name;
    label.append(avatar(member.name), who);
    item.append(
      label,
      button("Remove", "danger", async (event) => {
        const control = event.currentTarget;
        const ok = await askConfirm({
          title: `Remove ${member.name}?`,
          body: "This name leaves the group. Expenses already saved keep the name they stored.",
          confirmLabel: "Remove",
        });
        if (!ok) return;
        control.disabled = true;
        afterLeave(item, () => {
          replaceActive(removeMember(activeGroup(), member.id));
          saveBook(book);
          pending = { status: `Removed ${member.name}`, focus: "person" };
          render();
        });
      }),
    );
    list.append(item);
  }
  section.append(list);
  return section;
}

function moneyLine(name, cents, positive) {
  const line = document.createElement("div");
  line.className = "person-line";
  const who = document.createElement("span");
  who.append(avatar(name), document.createTextNode(name));
  const amount = document.createElement("span");
  amount.className = `money ${positive ? "money-positive" : "money-negative"}`;
  amount.textContent = `${positive ? "+" : "−"}${formatCents(Math.abs(cents))}`;
  line.append(who, amount);
  return line;
}

function renderOverview(effect) {
  const wrap = document.createElement("div");
  wrap.className = "overview";
  const group = activeGroup();
  const expenses = group?.expenses ?? [];
  const rows = summarize(group?.members ?? [], expenses);
  const transfers = settle(rows);
  const owed = rows.filter((row) => row.netCents > 0);
  const owes = rows.filter((row) => row.netCents < 0);
  const outstanding = owed.reduce((sum, row) => sum + row.netCents, 0);

  const grid = document.createElement("div");
  grid.className = "dashboard-grid";

  const balance = document.createElement("section");
  balance.className = "finance-card balance-card";
  const balanceLabel = document.createElement("p");
  balanceLabel.className = "hint";
  const figure = document.createElement("p");
  figure.className = "balance-figure money";
  const detail = document.createElement("p");
  detail.className = "hint";
  if (expenses.length === 0) {
    balanceLabel.textContent = "Group balance";
    figure.textContent = "No expenses yet";
    detail.textContent = "Totals appear after the first expense.";
  } else if (transfers.length === 0) {
    balanceLabel.textContent = "Group balance";
    figure.textContent = "All settled";
    detail.textContent = "No one pays anyone.";
  } else {
    balanceLabel.textContent = "Still to settle";
    figure.textContent = formatCents(outstanding);
    const lead = transfers[0];
    detail.textContent =
      transfers.length === 1
        ? `${lead.fromName} owes ${lead.toName} ${formatCents(lead.cents)}`
        : `${transfers.length} payments. ${lead.fromName} owes ${lead.toName} ${formatCents(lead.cents)}`;
  }
  balance.append(balanceLabel, figure, detail);

  const owedCard = document.createElement("section");
  owedCard.className = "finance-card";
  const owedTitle = document.createElement("h2");
  owedTitle.textContent = "Is owed";
  owedCard.append(owedTitle);
  if (owed.length === 0) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = expenses.length === 0 ? "Waiting on the first expense." : "No one is owed.";
    owedCard.append(empty);
  } else {
    for (const row of owed) owedCard.append(moneyLine(row.name, row.netCents, true));
  }

  const owesCard = document.createElement("section");
  owesCard.className = "finance-card";
  const owesTitle = document.createElement("h2");
  owesTitle.textContent = "Owes";
  owesCard.append(owesTitle);
  if (owes.length === 0) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = expenses.length === 0 ? "Waiting on the first expense." : "No one owes.";
    owesCard.append(empty);
  } else {
    for (const row of owes) owesCard.append(moneyLine(row.name, row.netCents, false));
  }

  grid.append(balance, owedCard, owesCard);
  wrap.append(grid, renderSummary(effect));
  return wrap;
}

function renderSettlementList(title, lines) {
  const block = document.createElement("div");
  const heading = document.createElement("h2");
  heading.textContent = title;
  block.append(heading);
  const list = document.createElement("ul");
  for (const line of lines) {
    const item = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = line;
    item.append(text);
    list.append(item);
  }
  block.append(list);
  return block;
}

function renderSummary(effect) {
  const wrap = document.createElement("section");
  wrap.className = "finance-card";
  const heading = document.createElement("h2");
  heading.textContent = "Paid and share";
  wrap.append(heading);
  const group = activeGroup();
  const expenses = group?.expenses ?? [];
  const rows = summarize(group?.members ?? [], expenses);
  if (rows.length === 0 || expenses.length === 0) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "Totals appear after the first expense.";
    wrap.append(empty);
    return wrap;
  }
  const table = document.createElement("table");
  const head = document.createElement("tr");
  for (const label of ["Name", "Paid", "Share", "Net"]) {
    const cell = document.createElement("th");
    cell.textContent = label;
    head.append(cell);
  }
  table.append(head);
  for (const row of rows) {
    const line = document.createElement("tr");
    line.dataset.summary = row.id;
    line.dataset.mark = row.id;
    const name = document.createElement("td");
    name.textContent = row.name;
    const paid = document.createElement("td");
    paid.textContent = formatCents(row.paidCents);
    const share = document.createElement("td");
    share.textContent = formatCents(row.shareCents);
    const net = document.createElement("td");
    net.textContent = `${row.netCents > 0 ? "+" : ""}${formatCents(row.netCents)}`;
    net.className = row.netCents > 0 ? "money money-positive" : row.netCents < 0 ? "money money-negative" : "money";
    line.append(name, paid, share, net);
    table.append(line);
  }
  wrap.append(table);
  const note = document.createElement("p");
  note.className = "hint";
  note.textContent = "Net is what this person paid minus their share. A positive net means the group owes them.";
  wrap.append(note);

  const transfers = settle(rows);
  const settlement = document.createElement("div");
  settlement.className = effect?.changedIds?.length ? "settlement just-arrived" : "settlement";
  if (transfers.length === 0) {
    const even = document.createElement("p");
    even.className = "hint";
    even.textContent = "Everyone is even. No one pays anyone.";
    settlement.append(even);
  } else {
    const fewest = document.createElement("p");
    fewest.className = "hint";
    fewest.textContent = "Fewest payments that settle everyone. Each person pays as few others as possible.";
    settlement.append(fewest);
    settlement.append(
      renderSettlementList(
        "Who pays whom",
        transfers.map(
          (transfer) =>
            `${transfer.fromName} pays ${transfer.toName} ${formatCents(transfer.cents)}`,
        ),
      ),
      renderSettlementList(
        "Who receives from whom",
        transfers.map(
          (transfer) =>
            `${transfer.toName} receives ${formatCents(transfer.cents)} from ${transfer.fromName}`,
        ),
      ),
    );
  }
  wrap.append(settlement);
  return wrap;
}

function centsToInput(cents) {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function percentToInput(units) {
  const whole = Math.floor(units / 100);
  const fraction = units % 100;
  if (fraction === 0) return String(whole);
  if (fraction % 10 === 0) return `${whole}.${fraction / 10}`;
  return `${whole}.${String(fraction).padStart(2, "0")}`;
}

function formatSplitInput(split, value) {
  if (split === "amount") return centsToInput(value);
  if (split === "percent") return percentToInput(value);
  return String(value);
}

function draftFromExpense(expense, members) {
  const memberIds = new Set(members.map((member) => member.id));
  const payers =
    Array.isArray(expense.payers) && expense.payers.length > 0
      ? expense.payers
      : [{ memberId: expense.paidById, cents: expense.amountCents }];
  const shares = new Map((expense.shares ?? []).map((share) => [share.memberId, share.cents]));
  let split = expense.split || "equal";
  const inputs = {};
  if (Array.isArray(expense.splitInputs) && expense.splitInputs.length > 0) {
    for (const row of expense.splitInputs) {
      if (memberIds.has(row.memberId)) inputs[row.memberId] = formatSplitInput(split, row.value);
    }
  } else if (split !== "equal") {
    split = "amount";
    for (const member of members) {
      const cents = shares.get(member.id);
      if (cents != null) inputs[member.id] = centsToInput(cents);
    }
  }
  const singleFull = payers.length === 1 && payers[0].cents === expense.amountCents;
  const missing =
    payers.some((payer) => !memberIds.has(payer.memberId)) ||
    [...shares.entries()].some(([id, cents]) => cents > 0 && !memberIds.has(id));
  return {
    description: expense.description ?? "",
    amount: centsToInput(expense.amountCents),
    date: expense.date ?? "",
    split,
    payers: payers.map((payer) => ({
      memberId: memberIds.has(payer.memberId) ? payer.memberId : "",
      amount: singleFull ? "" : centsToInput(payer.cents),
    })),
    inputs,
    missing,
  };
}

function createExpenseForm({ members, draft, submitLabel, onSave, onCancel, focusName }) {
  const description = input({
    type: "text",
    placeholder: "Groceries",
    autocomplete: "off",
    value: draft?.description ?? "",
  });
  if (focusName) description.dataset.focus = focusName;
  const expenseError = document.createElement("div");
  const amount = input({
    type: "text",
    inputMode: "decimal",
    placeholder: "12.50",
    value: draft?.amount ?? "",
  });
  const date = input({
    type: "date",
    value: draft?.date || new Date().toISOString().slice(0, 10),
  });
  const splitMode = document.createElement("select");
  for (const [value, label] of [
    ["equal", "Equal"],
    ["amount", "Exact amounts"],
    ["percent", "Percentages"],
    ["shares", "Shares"],
  ]) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    splitMode.append(option);
  }
  splitMode.value = draft?.split ?? "equal";
  const payerBox = document.createElement("div");
  payerBox.className = "payers";
  const payerRows = [];

  function syncPayerRows() {
    for (const item of payerRows) {
      item.paid.placeholder = payerRows.length === 1 ? "Full amount" : "Amount";
      item.remove.hidden = payerRows.length === 1;
    }
  }

  function addPayerRow(prefill = { memberId: "", amount: "" }) {
    const row = document.createElement("div");
    row.className = "payer-row";
    const select = document.createElement("select");
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = "Who paid?";
    select.append(blank);
    for (const member of members) {
      const option = document.createElement("option");
      option.value = member.id;
      option.textContent = member.name;
      select.append(option);
    }
    select.value = prefill.memberId || "";
    const paid = input({
      type: "text",
      inputMode: "decimal",
      placeholder: "Amount",
      value: prefill.amount || "",
    });
    const remove = button("Remove", "ghost", () => {
      if (payerRows.length === 1) return;
      payerRows.splice(
        payerRows.findIndex((item) => item.row === row),
        1,
      );
      row.remove();
      syncPayerRows();
      updatePreview();
    });
    row.append(select, paid, remove);
    payerBox.append(row);
    payerRows.push({ row, select, paid, remove });
    syncPayerRows();
  }

  const payerSeeds = draft?.payers?.length ? draft.payers : [{ memberId: "", amount: "" }];
  for (const seed of payerSeeds) addPayerRow(seed);

  const allocationBox = document.createElement("div");
  allocationBox.className = "allocations";
  function renderAllocations() {
    allocationBox.replaceChildren();
    const hint = document.createElement("p");
    hint.className = "hint";
    if (splitMode.value === "equal") {
      hint.textContent = "Split equally across the names in this group.";
      allocationBox.append(hint);
      return;
    }
    hint.textContent =
      splitMode.value === "amount"
        ? "Enter an amount for each person. The amounts must add up to the expense."
        : splitMode.value === "percent"
          ? "Enter a percentage for each person. The percentages must add up to 100."
          : "Enter how many shares each person has.";
    allocationBox.append(hint);
    const restore = draft && splitMode.value === draft.split ? draft.inputs : null;
    for (const member of members) {
      const control = input({
        type: "text",
        inputMode: splitMode.value === "shares" ? "numeric" : "decimal",
        placeholder: splitMode.value === "shares" ? "1" : splitMode.value === "percent" ? "0" : "0.00",
        value: restore?.[member.id] ?? "",
      });
      allocationBox.append(field(member.name, control));
    }
  }
  splitMode.addEventListener("change", () => {
    renderAllocations();
    updatePreview();
  });
  renderAllocations();

  const paidBlock = document.createElement("div");
  const paidLabel = document.createElement("p");
  paidLabel.className = "field-label";
  paidLabel.textContent = "Paid by";
  const addPayer = button("Add another payer", "", () => addPayerRow());
  paidBlock.append(paidLabel, payerBox, addPayer);

  const form = document.createElement("form");
  if (draft?.missing) {
    const note = document.createElement("p");
    note.className = "hint";
    note.textContent =
      "Some people on this expense are no longer in the group. Choose current names before saving.";
    form.append(note);
  }
  form.append(
    field("What was it", description),
    field("Amount", amount),
    field("Date", date),
    field("Split", splitMode),
    allocationBox,
    paidBlock,
  );
  const preview = document.createElement("p");
  preview.className = "hint shares";
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "primary";
  submit.textContent = submitLabel;
  const actions = document.createElement("div");
  actions.className = "form-actions";
  actions.append(submit);
  if (onCancel) actions.append(button("Cancel", "", onCancel));
  form.append(preview, actions);

  function updatePreview() {
    const cents = parseAmountToCents(amount.value);
    if (cents == null || !description.value.trim()) {
      preview.textContent = "";
      return;
    }
    const payers = payerRows.map((item) => {
      const raw = item.paid.value.trim();
      const paid = raw === "" && payerRows.length === 1 ? cents : parseCents(raw);
      return { memberId: item.select.value, cents: paid };
    });
    if (payers.some((payer) => !payer.memberId || payer.cents == null)) {
      preview.textContent = "";
      return;
    }
    let allocations;
    if (splitMode.value !== "equal") {
      const controls = [...allocationBox.querySelectorAll("input")];
      allocations = controls.map((control) => {
        if (splitMode.value === "amount") return parseCents(control.value, { allowZero: true });
        if (splitMode.value === "percent") return parsePercent(control.value);
        return parseShare(control.value);
      });
      if (allocations.some((value) => value == null)) {
        preview.textContent = "";
        return;
      }
    }
    try {
      const expense = createExpense({
        description: description.value,
        amountCents: cents,
        date: date.value,
        payers,
        members,
        split: splitMode.value,
        allocations,
      });
      preview.textContent = `Shares: ${expense.shares.map((share) => `${share.name} ${formatCents(share.cents)}`).join(" · ")}`;
    } catch {
      preview.textContent = "";
    }
  }

  form.addEventListener("input", () => {
    expenseError.replaceChildren();
    updatePreview();
  });
  form.addEventListener("change", () => {
    expenseError.replaceChildren();
    updatePreview();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const cents = parseAmountToCents(amount.value);
    if (cents == null) {
      expenseError.replaceChildren(message("Enter an amount like 12.50"));
      markInvalid(amount);
      setStatus("");
      return;
    }
    if (!date.value) {
      expenseError.replaceChildren(message("Choose a date"));
      markInvalid(date);
      setStatus("");
      return;
    }
    const missingPayer = payerRows.find((item) => !item.select.value);
    if (missingPayer) {
      expenseError.replaceChildren(message("Choose who paid from the name list"));
      markInvalid(missingPayer.select);
      setStatus("");
      return;
    }
    const payers = payerRows.map((item) => {
      const raw = item.paid.value.trim();
      const paid = raw === "" && payerRows.length === 1 ? cents : parseCents(raw);
      return { memberId: item.select.value, cents: paid, control: item.paid };
    });
    const missingPaid = payers.find((payer) => payer.cents == null);
    if (missingPaid) {
      expenseError.replaceChildren(message("Enter how much each payer paid"));
      markInvalid(missingPaid.control);
      setStatus("");
      return;
    }
    let allocations;
    if (splitMode.value !== "equal") {
      const controls = [...allocationBox.querySelectorAll("input")];
      allocations = controls.map((control) => {
        if (splitMode.value === "amount") return parseCents(control.value, { allowZero: true });
        if (splitMode.value === "percent") return parsePercent(control.value);
        return parseShare(control.value);
      });
      const missing = allocations.findIndex((value) => value == null);
      if (missing >= 0) {
        const text =
          splitMode.value === "amount"
            ? "Enter an amount for each person"
            : splitMode.value === "percent"
              ? "Enter a percentage for each person"
              : "Enter a whole number of shares for each person";
        expenseError.replaceChildren(message(text));
        markInvalid(controls[missing]);
        setStatus("");
        return;
      }
    }
    try {
      onSave({
        description: description.value,
        amountCents: cents,
        date: date.value,
        payers: payers.map(({ memberId, cents: paid }) => ({ memberId, cents: paid })),
        split: splitMode.value,
        allocations,
      });
    } catch (error) {
      const target = !description.value.trim() ? description : amount;
      expenseError.replaceChildren(message(error.message));
      markInvalid(target);
      setStatus("");
    }
  });
  updatePreview();

  const wrap = document.createElement("div");
  wrap.append(form, expenseError);
  return wrap;
}

function renderExpenses(effect) {
  const section = document.createElement("section");
  section.className = "finance-card";
  const title = document.createElement("h2");
  title.textContent = "Expenses";
  section.append(title);

  const group = activeGroup();
  const members = group?.members ?? [];
  if (members.length === 0) {
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = "Add at least one name before recording an expense.";
    section.append(hint);
    return section;
  }

  section.append(
    createExpenseForm({
      members,
      submitLabel: "Add expense",
      focusName: effect?.focus === "expense" ? "expense" : "",
      onSave(fields) {
        const current = activeGroup();
        const before = summarize(members, current.expenses);
        const expense = createExpense({ ...fields, members });
        const expenses = [expense, ...current.expenses];
        replaceActive({ ...current, expenses });
        saveBook(book);
        pending = {
          status: `Added ${expense.description}, paid by ${expense.paidByName}`,
          focus: "expense",
          arrivedId: expense.id,
          changedIds: changedMemberIds(before, summarize(members, expenses)),
        };
        render();
      },
    }),
  );

  const list = document.createElement("ul");
  if (group.expenses.length === 0) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No expenses yet.";
    section.append(empty);
    return section;
  }
  for (const expense of group.expenses) {
    const item = document.createElement("li");
    item.dataset.mark = expense.id;
    const editing = editingExpenseId === expense.id;
    if (editing) item.classList.add("editing");
    const copy = document.createElement("div");
    copy.className = "expense-copy";
    const heading = document.createElement("p");
    heading.className = "expense-title";
    heading.textContent = expense.description;
    const meta = document.createElement("p");
    meta.className = "meta";
    const splitLabel = { equal: "Equal", amount: "Exact amounts", percent: "Percentages", shares: "Shares" }[
      expense.split
    ] ?? "Equal";
    const payerLabel =
      expense.payers?.length > 1
        ? expense.payers.map((payer) => `${payer.name} ${formatCents(payer.cents)}`).join(", ")
        : (expense.payers?.[0]?.name ?? expense.paidByName);
    meta.textContent = `${formatCents(expense.amountCents)} · ${expense.date} · ${splitLabel} · Paid by ${payerLabel}`;
    const shares = document.createElement("p");
    shares.className = "shares";
    shares.textContent = expense.shares
      .map((share) => `${share.name} ${formatCents(share.cents)}`)
      .join(" · ");
    copy.append(heading, meta, shares);
    const actions = document.createElement("div");
    actions.className = "expense-actions";
    const editButton = button(editing ? "Close" : "Edit", "", () => {
      const open = editingExpenseId === expense.id;
      editingExpenseId = open ? null : expense.id;
      if (!open) pending = { focus: "expense-edit" };
      render();
    });
    editButton.setAttribute("aria-expanded", editing ? "true" : "false");
    actions.append(
      editButton,
      button("Delete", "danger", async (event) => {
        const control = event.currentTarget;
        const ok = await askConfirm({
          title: `Delete ${expense.description}?`,
          body: "The expense leaves the book. You can add it again if you still need it.",
          confirmLabel: "Delete",
        });
        if (!ok) return;
        control.disabled = true;
        afterLeave(item, () => {
          const current = activeGroup();
          const before = summarize(current.members, current.expenses);
          const expenses = current.expenses.filter((entry) => entry.id !== expense.id);
          if (editingExpenseId === expense.id) editingExpenseId = null;
          replaceActive({ ...current, expenses });
          saveBook(book);
          pending = {
            status: `Deleted ${expense.description}`,
            focus: "expense",
            changedIds: changedMemberIds(before, summarize(current.members, expenses)),
          };
          render();
        });
      }),
    );
    const head = document.createElement("div");
    head.className = "expense-head";
    head.append(copy, actions);
    item.append(head);
    if (editing) {
      const editor = document.createElement("div");
      editor.className = "expense-editor";
      editor.append(
        createExpenseForm({
          members,
          draft: draftFromExpense(expense, members),
          submitLabel: "Save changes",
          focusName: effect?.focus === "expense-edit" ? "expense-edit" : "",
          onCancel: () => {
            editingExpenseId = null;
            render();
          },
          onSave(fields) {
            const current = activeGroup();
            const before = summarize(current.members, current.expenses);
            const revised = reviseExpense(expense, { ...fields, members });
            const expenses = current.expenses.map((entry) => (entry.id === expense.id ? revised : entry));
            replaceActive({ ...current, expenses });
            saveBook(book);
            editingExpenseId = null;
            pending = {
              status: `Updated ${revised.description}, paid by ${revised.paidByName}`,
              arrivedId: revised.id,
              changedIds: changedMemberIds(before, summarize(current.members, expenses)),
            };
            render();
          },
        }),
      );
      item.append(editor);
    }
    list.append(item);
  }
  section.append(list);
  return section;
}

render();
