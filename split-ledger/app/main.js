import { saveBook, loadBook } from "../data/store.js";
import { createExpense, settle, summarize } from "../domain/expenses.js";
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
let book = loadBook();
saveBook(book);
let pending = null;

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
  app.replaceChildren();
  app.append(renderTabs(effect));
  const group = activeGroup();
  if (group && !book.viewHidden) {
    const layout = document.createElement("div");
    layout.id = "group-view";
    layout.className = effect?.shown ? "layout view-arrive" : "layout";
    layout.append(renderGroup(effect), renderExpenses(effect));
    app.append(layout);
  } else if (group && book.viewHidden) {
    const note = document.createElement("p");
    note.className = "hint hidden-note";
    note.textContent = `${group.name} is hidden. Choose its tab to show it.`;
    app.append(note);
  }
  if (effect?.arrivedId) {
    for (const node of app.querySelectorAll(`[data-mark="${effect.arrivedId}"]`)) {
      node.classList.add("just-arrived");
    }
  }
  if (effect?.savedGroup) app.querySelector("#group-name")?.classList.add("just-saved");
  for (const id of effect?.changedIds ?? []) {
    app.querySelector(`[data-summary="${id}"]`)?.classList.add("just-changed");
  }
  if (effect?.status) setStatus(effect.status);
  app.querySelector(`[data-focus="${effect?.focus ?? ""}"]`)?.focus();
}

function renderTabs(effect) {
  const bar = document.createElement("div");
  bar.className = "tabbar";
  const list = document.createElement("div");
  list.className = "tablist";
  list.setAttribute("role", "tablist");
  list.setAttribute("aria-label", "Groups");
  for (const group of book.groups) {
    const selected = group.id === book.activeGroupId;
    const open = selected && !book.viewHidden;
    const tab = button(group.name, "tab", () => {
      if (open) {
        book = hideGroupView(book);
        pending = { status: `Hid ${group.name}` };
      } else {
        book = showGroup(book, group.id);
        pending = { status: `Showing ${group.name}`, shown: true };
      }
      saveBook(book);
      render();
    });
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", selected ? "true" : "false");
    tab.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) tab.setAttribute("aria-controls", "group-view");
    if (selected && book.viewHidden) tab.classList.add("view-hidden");
    list.append(tab);
  }
  const actions = document.createElement("div");
  actions.className = "tab-actions";
  if (activeGroup() && !book.viewHidden) {
    actions.append(
      button("Hide view", "hide-view", () => {
        const name = activeGroup().name;
        book = hideGroupView(book);
        saveBook(book);
        pending = { status: `Hid ${name}` };
        render();
      }),
    );
  }

  const name = input({ type: "text", placeholder: "Trip, couple, house", autocomplete: "off" });
  if (effect?.focus === "new-group") name.dataset.focus = "new-group";
  const errorSlot = document.createElement("div");
  const create = button("Create group", "create", () => {
    try {
      const title = name.value.trim();
      book = addGroup(book, name.value);
      saveBook(book);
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
  actions.append(creator);
  bar.append(list, actions);
  return bar;
}

function renderGroup(effect) {
  const group = activeGroup();
  const section = document.createElement("section");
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
  const add = button("Add name", "", () => {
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
    label.textContent = member.name;
    item.append(
      label,
      button("Remove", "ghost", (event) => {
        event.currentTarget.disabled = true;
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
  section.append(renderSummary(effect));
  return section;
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
  const wrap = document.createElement("div");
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
    net.className = row.netCents > 0 ? "plus" : row.netCents < 0 ? "minus" : "";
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

function renderExpenses(effect) {
  const section = document.createElement("section");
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

  const description = input({ type: "text", placeholder: "Groceries", autocomplete: "off" });
  if (effect?.focus === "expense") description.dataset.focus = "expense";
  const expenseError = document.createElement("div");
  const amount = input({ type: "text", inputMode: "decimal", placeholder: "12.50" });
  const date = input({ type: "date", value: new Date().toISOString().slice(0, 10) });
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
  const payerBox = document.createElement("div");
  payerBox.className = "payers";
  const payerRows = [];

  function addPayerRow() {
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
    const paid = input({ type: "text", inputMode: "decimal", placeholder: "Amount" });
    const remove = button("Remove", "ghost", () => {
      if (payerRows.length === 1) return;
      payerRows.splice(payerRows.findIndex((item) => item.row === row), 1);
      row.remove();
      for (const item of payerRows) {
        item.paid.placeholder = payerRows.length === 1 ? "Full amount" : "Amount";
        item.remove.hidden = payerRows.length === 1;
      }
    });
    row.append(select, paid, remove);
    payerBox.append(row);
    payerRows.push({ row, select, paid, remove });
    for (const item of payerRows) {
      item.paid.placeholder = payerRows.length === 1 ? "Full amount" : "Amount";
      item.remove.hidden = payerRows.length === 1;
    }
  }
  addPayerRow();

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
    for (const member of members) {
      allocationBox.append(
        field(
          member.name,
          input({
            type: "text",
            inputMode: splitMode.value === "shares" ? "numeric" : "decimal",
            placeholder: splitMode.value === "shares" ? "1" : splitMode.value === "percent" ? "0" : "0.00",
          }),
        ),
      );
    }
  }
  splitMode.addEventListener("change", renderAllocations);
  renderAllocations();

  const paidBlock = document.createElement("div");
  const paidLabel = document.createElement("p");
  paidLabel.className = "field-label";
  paidLabel.textContent = "Paid by";
  paidBlock.append(paidLabel, payerBox, button("Add another payer", "", addPayerRow));

  const form = document.createElement("form");
  form.append(
    field("What was it", description),
    field("Amount", amount),
    field("Date", date),
    field("Split", splitMode),
    allocationBox,
    paidBlock,
  );
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.textContent = "Add expense";
  form.append(submit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const cents = parseAmountToCents(amount.value);
    if (cents == null) {
      expenseError.replaceChildren(message("Enter an amount like 12.50"));
      markInvalid(amount);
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
      const before = summarize(members, group.expenses);
      const expense = createExpense({
        description: description.value,
        amountCents: cents,
        date: date.value,
        payers: payers.map(({ memberId, cents: paid }) => ({ memberId, cents: paid })),
        members,
        split: splitMode.value,
        allocations,
      });
      const expenses = [expense, ...group.expenses];
      replaceActive({ ...group, expenses });
      saveBook(book);
      pending = {
        status: `Added ${expense.description}, paid by ${expense.paidByName}`,
        focus: "expense",
        arrivedId: expense.id,
        changedIds: changedMemberIds(before, summarize(members, expenses)),
      };
      render();
    } catch (error) {
      const target = !description.value.trim() ? description : amount;
      expenseError.replaceChildren(message(error.message));
      markInvalid(target);
      setStatus("");
    }
  });
  section.append(form, expenseError);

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
    const copy = document.createElement("div");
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
    item.append(
      copy,
      button("Delete", "ghost", (event) => {
        event.currentTarget.disabled = true;
        afterLeave(item, () => {
          const current = activeGroup();
          const before = summarize(current.members, current.expenses);
          const expenses = current.expenses.filter((entry) => entry.id !== expense.id);
          replaceActive({ ...current, expenses });
          saveBook(book);
          pending = {
            status: `Deleted ${expense.description}`,
            focus: "expense",
            changedIds: changedMemberIds(before, summarize(members, expenses)),
          };
          render();
        });
      }),
    );
    list.append(item);
  }
  section.append(list);
  return section;
}

render();
