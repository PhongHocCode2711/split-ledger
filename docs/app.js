import { calculateLedger, comparisonExample, demoLedger, limits, parseAmount, splitShares, validateLedger } from "./ledger.js";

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

function renderPayments(container, transfers, names, emptyText) {
  container.replaceChildren();
  if (!transfers.length) container.append(element("p", emptyText, "empty"));
  for (const { from, to, amount } of transfers) {
    const row = element("div", undefined, "payment");
    row.append(element("p", names.get(from) + " → " + names.get(to)), element("strong", format(amount)));
    container.append(row);
  }
}

function transferCount(count) {
  return count + (count === 1 ? " transfer" : " transfers");
}

function comparePlans(example) {
  const group = example ? comparisonExample() : ledger;
  const { greedy, transfers, people } = calculateLedger(group);
  const names = new Map(people.map(person => [person.id, person.name]));
  const saved = greedy.length - transfers.length;
  $("#own-plan").setAttribute("aria-pressed", String(!example));
  $("#example-plan").setAttribute("aria-pressed", String(example));
  $("#comparison-summary").textContent = group.title + " · " + (saved
    ? transferCount(greedy.length) + " → " + transferCount(transfers.length) + ". Save " + transferCount(saved) + "."
    : !greedy.length ? "No payments needed." : "Both plans use the minimum of " + transferCount(greedy.length) + ".");
  renderPayments($("#greedy-plan"), greedy, names, "Already settled");
  renderPayments($("#optimal-plan"), transfers, names, "Already settled");
}

function openComparison(example) {
  comparePlans(example);
  $("#compare-dialog").showModal();
}
$("#compare").addEventListener("click", () => openComparison(false));
$("#own-plan").addEventListener("click", () => comparePlans(false));
$("#example-plan").addEventListener("click", () => comparePlans(true));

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

  const saved = result.greedy.length - result.transfers.length;
  message("#plan-summary", result.transfers.length ? "Minimum of " + transferCount(result.transfers.length)
    + (saved ? " · Save " + transferCount(saved) + " vs. largest first" : "") : "");
  renderPayments($("#payments"), result.transfers, names,
    ledger.expenses.length ? "Everyone is settled." : "Payments appear after adding expenses.");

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

function previewShares() {
  const inputs = [...$("#participants").querySelectorAll("input")];
  const selected = inputs.filter(input => input.checked).map(input => input.value);
  let note = "Enter a whole VND amount to preview each share.";
  let shares = new Map();
  if (!selected.length) note = "Choose at least one participant.";
  else {
    try {
      const amount = parseAmount(expenseForm.elements.amount.value);
      shares = new Map(splitShares(amount, selected).map(({ id, share }) => [id, share]));
      const extra = amount % selected.length;
      note = "Total " + format(amount) + (extra ? " · " + extra + (extra === 1 ? " person pays" : " people pay") + " 1 ₫ extra in group order." : " · Equal shares.");
    } catch { /* Leave the preview empty until the amount is valid. */ }
  }
  for (const input of inputs)
    input.parentElement.querySelector(".person-share").textContent = shares.has(input.value) ? format(shares.get(input.value)) : "";
  $("#split-note").textContent = note;
}

expenseForm.elements.amount.addEventListener("input", previewShares);
$("#participants").addEventListener("change", previewShares);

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
    label.append(checked, element("span", person.name), element("strong", "", "person-share"));
    participants.append(label);
  }
  previewShares();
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
    // v1 has at most 185,270 text code units (including repeated IDs).
    // Even at six bytes per JSON escape, 2 MiB leaves room for formatting.
    if (file.size > 2 * 1024 * 1024) throw new Error("Choose a backup up to 2 MiB.");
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
if (location.hash === "#five-friends") openComparison(true);
