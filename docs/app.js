import { calculateLedger, demoLedger, limits, parseAmount, validateLedger } from "./ledger.js";

const $ = selector => document.querySelector(selector);
const key = "split-ledger-v1";
const expenseDialog = $("#expense-dialog");
const groupDialog = $("#group-dialog");
const expenseForm = $("#expense-form");
const renameForm = $("#rename-form");
const memberForm = $("#member-form");
const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });
const format = amount => money.format(amount);
let editing = null;
let replacement = null;
let timer;
let ledger = demoLedger();

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function message(target, text = "") {
  const node = $(target);
  node.textContent = text;
  node.hidden = !text;
}

function announce(text) {
  clearTimeout(timer);
  message("#notice", text);
  timer = setTimeout(() => message("#notice"), 3200);
}

function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(ledger));
    $("#storage-status").textContent = "Saved in this browser";
  } catch {
    $("#storage-status").textContent = "Export a backup to save";
  }
}

function commit(next) {
  ledger = validateLedger(next);
  persist();
  render();
}

function render() {
  const result = calculateLedger(ledger);
  const names = new Map(ledger.members.map(person => [person.id, person.name]));
  $("#group-name").textContent = ledger.title;
  $("#total").textContent = format(result.total);
  $("#expense-count").textContent = ledger.expenses.length;
  $("#member-count").textContent = ledger.members.length;
  $("#new-expense").disabled = !ledger.members.length || ledger.expenses.length >= limits.expenses;

  const expenseList = $("#expense-list");
  expenseList.replaceChildren();
  if (!ledger.expenses.length) {
    expenseList.append(element("p", ledger.members.length ? "No expenses yet. Add one to start splitting."
      : "Add members in Manage group before entering expenses.", "empty"));
  }
  for (const expense of [...ledger.expenses].reverse()) {
    const row = element("article", undefined, "expense-item");
    const copy = element("div", undefined, "expense-copy");
    const open = element("button", expense.title, "text-button expense-name");
    open.type = "button";
    open.setAttribute("aria-label", "Edit " + expense.title);
    open.addEventListener("click", () => editExpense(expense));
    copy.append(open, element("p", "Paid by " + names.get(expense.payerId) + " · Split among " + expense.participants.length));
    row.append(copy, element("strong", format(expense.amount), "expense-money"));
    expenseList.append(row);
  }

  const payments = $("#payments");
  payments.replaceChildren();
  if (!result.transfers.length)
    payments.append(element("p", ledger.expenses.length ? "Everyone is settled." : "Payments appear after adding expenses.", "empty"));
  for (const transfer of result.transfers) {
    const row = element("div", undefined, "payment");
    row.append(element("p", names.get(transfer.from) + " → " + names.get(transfer.to)), element("strong", format(transfer.amount)));
    payments.append(row);
  }

  const balances = $("#balances");
  balances.hidden = !result.people.length;
  balances.replaceChildren(element("h3", "Balances"));
  for (const person of result.people) {
    const row = element("div", undefined, "balance");
    const copy = element("p");
    copy.append(element("strong", person.name),
      element("span", "Paid " + format(person.paid) + " · Share " + format(person.share)));
    const amount = element("strong", (person.balance > 0 ? "+" : "") + format(person.balance),
      person.balance > 0 ? "positive" : person.balance < 0 ? "negative" : "");
    row.append(copy, amount);
    balances.append(row);
  }
  if (groupDialog.open) updatePeople();
}

function editExpense(expense = null) {
  editing = expense;
  expenseForm.reset();
  message("#expense-error");
  $("#expense-dialog-title").textContent = expense ? "Edit expense" : "Add expense";
  $("#delete-expense").hidden = !expense;
  $("#delete-confirm").hidden = true;
  expenseForm.elements.title.value = expense?.title ?? "";
  expenseForm.elements.amount.value = expense?.amount ?? "";
  const payer = $("#payer");
  payer.replaceChildren(...ledger.members.map(person => new Option(person.name, person.id)));
  if (expense) payer.value = expense.payerId;

  const participants = $("#participants");
  participants.replaceChildren();
  const selected = new Set(expense?.participants ?? ledger.members.map(person => person.id));
  for (const person of ledger.members) {
    const label = element("label");
    const checked = element("input");
    checked.type = "checkbox";
    checked.name = "participant";
    checked.value = person.id;
    checked.checked = selected.has(person.id);
    label.append(checked, person.name);
    participants.append(label);
  }
  expenseDialog.showModal();
}

function updatePeople() {
  const list = $("#member-list");
  list.replaceChildren();
  const used = new Set(ledger.expenses.flatMap(expense => [expense.payerId, ...expense.participants]));
  for (const person of ledger.members) {
    const row = element("li");
    row.append(element("span", person.name));
    const remove = element("button", used.has(person.id) ? "In use" : "Remove", "text-button");
    remove.type = "button";
    remove.disabled = used.has(person.id);
    remove.setAttribute("aria-label", used.has(person.id) ? person.name + " has expenses" : "Remove " + person.name);
    remove.addEventListener("click", () => commit({ ...ledger, members: ledger.members.filter(other => other.id !== person.id) }));
    row.append(remove);
    list.append(row);
  }
  memberForm.querySelector("button").disabled = ledger.members.length >= limits.people;
}

function groupSettings() {
  renameForm.elements.title.value = ledger.title;
  memberForm.reset();
  message("#group-error");
  $("#replace-confirm").hidden = true;
  replacement = null;
  updatePeople();
  groupDialog.showModal();
}

function stageReplacement(next, description) {
  replacement = next;
  $("#replace-copy").textContent = description + " This will replace the group saved in this browser.";
  $("#replace-confirm").hidden = false;
  $("#keep-current").focus();
}

try {
  const saved = localStorage.getItem(key);
  if (saved) ledger = validateLedger(JSON.parse(saved));
} catch {
  announce("Saved data could not be read. The sample group is open.");
}

$("#new-expense").addEventListener("click", () => editExpense());
$("#group-settings").addEventListener("click", groupSettings);
for (const button of document.querySelectorAll("[data-close]"))
  button.addEventListener("click", () => button.closest("dialog").close());

expenseForm.addEventListener("submit", event => {
  event.preventDefault();
  message("#expense-error");
  try {
    const data = new FormData(expenseForm);
    const item = {
      id: editing?.id ?? crypto.randomUUID(), title: data.get("title"), amount: parseAmount(data.get("amount")),
      payerId: data.get("payer"), participants: data.getAll("participant")
    };
    const expenses = editing ? ledger.expenses.map(expense => expense.id === editing.id ? item : expense)
      : [...ledger.expenses, item];
    commit({ ...ledger, expenses });
    expenseDialog.close();
    announce(editing ? "Expense updated." : "Expense added.");
  } catch (error) {
    message("#expense-error", error.message);
  }
});
$("#delete-expense").addEventListener("click", () => { $("#delete-confirm").hidden = false; $("#keep-expense").focus(); });
$("#keep-expense").addEventListener("click", () => { $("#delete-confirm").hidden = true; $("#delete-expense").focus(); });
$("#confirm-delete").addEventListener("click", () => {
  if (!editing) return;
  commit({ ...ledger, expenses: ledger.expenses.filter(expense => expense.id !== editing.id) });
  expenseDialog.close();
  announce("Expense removed.");
});

renameForm.addEventListener("submit", event => {
  event.preventDefault();
  message("#group-error");
  try {
    commit({ ...ledger, title: renameForm.elements.title.value });
    renameForm.elements.title.value = ledger.title;
    announce("Group name saved.");
  } catch (error) { message("#group-error", error.message); }
});
memberForm.addEventListener("submit", event => {
  event.preventDefault();
  message("#group-error");
  try {
    commit({ ...ledger, members: [...ledger.members, { id: crypto.randomUUID(), name: memberForm.elements.name.value }] });
    memberForm.reset();
  } catch (error) { message("#group-error", error.message); }
});
$("#fresh-group").addEventListener("click", () =>
  stageReplacement({ version: 1, title: "New group", members: [], expenses: [] }, "Start an empty ledger?"));
$("#import-file").addEventListener("change", async event => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  message("#group-error");
  $("#replace-confirm").hidden = true;
  replacement = null;
  try {
    if (file.size > 256 * 1024) throw new Error("Choose a backup up to 256 KiB.");
    const imported = validateLedger(JSON.parse(await file.text()));
    if (groupDialog.open)
      stageReplacement(imported, "Restore “" + imported.title + "” with " + imported.expenses.length + " expenses?");
  } catch (error) {
    message("#group-error", error instanceof SyntaxError ? "This backup is not valid JSON." : error.message);
  }
});
$("#keep-current").addEventListener("click", () => { replacement = null; $("#replace-confirm").hidden = true; });
$("#replace-group").addEventListener("click", () => {
  if (!replacement) return;
  commit(replacement);
  replacement = null;
  groupDialog.close();
  announce("Group loaded.");
});
$("#download").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(ledger, null, 2)], { type: "application/json" }));
  const link = element("a");
  link.download = "split-ledger-backup.json";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
render();
