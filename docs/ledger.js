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

// The caller provides unique participants in group order, as in validateLedger.
export function splitShares(amount, participants) {
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > limits.amount || !participants.length)
    throw new Error("Enter a valid amount and select at least one person.");
  const base = Math.floor(amount / participants.length);
  const remainder = amount % participants.length;
  return participants.map((id, index) => ({ id, share: base + Number(index < remainder) }));
}

export function calculateLedger(value) {
  const ledger = validateLedger(value);
  const balances = new Map(ledger.members.map(member => [member.id, { ...member, paid: 0, share: 0, balance: 0 }]));
  let total = 0;
  for (const expense of ledger.expenses) {
    total += expense.amount;
    balances.get(expense.payerId).paid += expense.amount;
    for (const { id, share } of splitShares(expense.amount, expense.participants))
      balances.get(id).share += share;
  }
  const people = [...balances.values()];
  for (const person of people) person.balance = person.paid - person.share;

  const active = people.filter(person => person.balance !== 0);
  const greedy = settleGroup(active);
  const debtCount = active.filter(person => person.balance < 0).length;
  const lowerBound = Math.max(debtCount, active.length - debtCount);
  // Keep the existing order when the greedy plan already reaches the lower bound.
  const candidate = greedy.length === lowerBound ? greedy : zeroSumGroups(active).flatMap(settleGroup);
  const transfers = candidate.length < greedy.length ? candidate : greedy;
  return { total, people, transfers, greedy };
}

// A group of k people with net balance zero needs at most k - 1 transfers.
// Conversely, each connected component of any valid plan must sum to zero.
// Maximize the number of components by ordering people so as many prefixes
// as possible sum to zero. Each pair of successive cuts defines one group.
function zeroSumGroups(people) {
  const size = 1 << people.length; // At most 2^12 after validation.
  const sums = new Float64Array(size); // Balances can exceed 32-bit integers.
  const cuts = new Uint8Array(size);
  const last = new Uint8Array(size);
  for (let mask = 1; mask < size; mask++) {
    const first = mask & -mask;
    sums[mask] = sums[mask ^ first] + people[31 - Math.clz32(first)].balance;
    let best = -1;
    for (let bits = mask; bits; bits &= bits - 1) {
      const bit = bits & -bits;
      const previous = cuts[mask ^ bit];
      if (previous > best) {
        best = previous;
        last[mask] = 31 - Math.clz32(bit);
      }
    }
    cuts[mask] = best + Number(sums[mask] === 0);
  }
  const groups = [];
  let mask = size - 1;
  while (mask) {
    if (sums[mask] === 0) groups.push([]);
    const index = last[mask];
    groups.at(-1).push(people[index]);
    mask ^= 1 << index;
  }
  return groups;
}

function settleGroup(people) {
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
  return transfers;
}

export function comparisonExample() {
  return {
    version: 1, title: "Five friends",
    members: ["An", "Bao", "Chi", "Dung", "Ha"].map(name => ({ id: name, name })),
    expenses: [
      { id: "1", title: "Lunch", amount: 70000, payerId: "Dung", participants: ["Bao"] },
      { id: "2", title: "Museum", amount: 50000, payerId: "Dung", participants: ["Chi"] },
      { id: "3", title: "Train", amount: 80000, payerId: "Ha", participants: ["An"] }
    ]
  };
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
