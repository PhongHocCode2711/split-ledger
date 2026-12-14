export const limits = Object.freeze({ people: 12, expenses: 200, amount: 1_000_000_000 });

function requiredText(value, maximum, label) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maximum)
    throw new Error(label + " must contain 1–" + maximum + " characters.");
  return value.trim();
}

export function parseAmount(text) {
  if (typeof text !== "string" || !/^[0-9]+$/u.test(text.trim()))
    throw new Error("Enter a whole VND amount using digits.");
  const value = Number(text.trim());
  if (!Number.isSafeInteger(value) || value < 1 || value > limits.amount)
    throw new Error("Enter an amount between 1 and 1,000,000,000 ₫.");
  return value;
}

export function validateLedger(value) {
  if (value?.version !== 1 || !Array.isArray(value.members) || !Array.isArray(value.expenses))
    throw new Error("Choose a SplitLedger version 1 backup.");
  if (value.members.length > limits.people || value.expenses.length > limits.expenses)
    throw new Error("A ledger supports up to 12 people and 200 expenses.");
  const title = requiredText(value.title, 70, "Group name");
  const ids = new Set();
  const names = new Set();
  const members = value.members.map(row => {
    const id = requiredText(row?.id, 60, "Person ID");
    const name = requiredText(row?.name, 40, "Person name");
    const key = name.normalize("NFC").toLowerCase();
    if (ids.has(id) || names.has(key)) throw new Error("Each person needs a unique name and ID.");
    ids.add(id);
    names.add(key);
    return { id, name };
  });
  const expenseIds = new Set();
  const expenses = value.expenses.map(row => {
    const id = requiredText(row?.id, 60, "Expense ID");
    const title = requiredText(row?.title, 80, "Expense description");
    if (expenseIds.has(id)) throw new Error("Expense IDs must be unique.");
    expenseIds.add(id);
    if (!Number.isSafeInteger(row.amount) || row.amount < 1 || row.amount > limits.amount)
      throw new Error("Each expense needs a valid whole VND amount.");
    if (!ids.has(row.payerId) || !Array.isArray(row.participants))
      throw new Error("An expense refers to an unknown person.");
    const participants = new Set(row.participants);
    if (!row.participants.length || participants.size !== row.participants.length ||
        row.participants.some(person => !ids.has(person)))
      throw new Error("Choose at least one valid participant per expense.");
    // Member order determines which shares receive the leftover đồng.
    return { id, title, amount: row.amount, payerId: row.payerId,
      participants: members.filter(person => participants.has(person.id)).map(person => person.id) };
  });
  return { version: 1, title, members, expenses };
}

export function calculateLedger(value) {
  const ledger = validateLedger(value);
  const balances = new Map(ledger.members.map(member => [member.id, { ...member, paid: 0, share: 0, balance: 0 }]));
  let total = 0;
  for (const expense of ledger.expenses) {
    total += expense.amount;
    balances.get(expense.payerId).paid += expense.amount;
    const base = Math.floor(expense.amount / expense.participants.length);
    const remainder = expense.amount % expense.participants.length;
    for (const [index, person] of expense.participants.entries())
      balances.get(person).share += base + Number(index < remainder);
  }
  const people = [...balances.values()];
  for (const person of people) person.balance = person.paid - person.share;

  const debtors = people.filter(person => person.balance < 0)
    .map(person => ({ id: person.id, remaining: -person.balance }))
    .sort((a, b) => b.remaining - a.remaining);
  const creditors = people.filter(person => person.balance > 0)
    .map(person => ({ id: person.id, remaining: person.balance }))
    .sort((a, b) => b.remaining - a.remaining);

  const transfers = [];
  let debtor = 0;
  let creditor = 0;
  while (debtor < debtors.length && creditor < creditors.length) {
    const from = debtors[debtor];
    const to = creditors[creditor];
    const amount = Math.min(from.remaining, to.remaining);
    transfers.push({ from: from.id, to: to.id, amount });
    from.remaining -= amount;
    to.remaining -= amount;
    if (!from.remaining) debtor++;
    if (!to.remaining) creditor++;
  }
  return { total, people, transfers };
}

export function demoLedger() {
  return {
    version: 1,
    title: "Da Lat weekend",
    members: [
      { id: "linh", name: "Linh" }, { id: "minh", name: "Minh" },
      { id: "an", name: "An" }, { id: "vy", name: "Vy" }
    ],
    expenses: [
      { id: "stay", title: "Homestay", amount: 1_650_000, payerId: "linh", participants: ["linh", "minh", "an", "vy"] },
      { id: "ride", title: "Airport ride", amount: 320_000, payerId: "minh", participants: ["linh", "minh", "an", "vy"] },
      { id: "coffee", title: "Coffee & breakfast", amount: 235_000, payerId: "vy", participants: ["linh", "an", "vy"] },
      { id: "tickets", title: "Garden tickets", amount: 360_000, payerId: "an", participants: ["linh", "minh", "an", "vy"] }
    ]
  };
}
