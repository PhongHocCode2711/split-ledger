import assert from "node:assert/strict";
import test from "node:test";
import { calculateLedger, comparisonExample, demoLedger, limits, splitShares } from "../docs/ledger.js";

// Construct a ledger for any zero-sum vector without using the settlement code.
// The last person acts as a clearing account. No transfer suggestions are assumed.
function ledgerFor(values) {
  const members = values.map((_, i) => ({ id: "m" + i, name: "Member " + i }));
  const hub = members.at(-1)?.id;
  const expenses = [];
  for (const [i, value] of values.slice(0, -1).entries()) {
    const id = members[i].id;
    let remaining = Math.abs(value);
    while (remaining) {
      const amount = Math.min(remaining, limits.amount);
      expenses.push({
        id: String(expenses.length), title: "Shared item", amount,
        payerId: value < 0 ? hub : id, participants: [value < 0 ? id : hub]
      });
      remaining -= amount;
    }
  }
  return { version: 1, title: "Test", members, expenses };
}

function checkPlan(values) {
  const { people, transfers, greedy } = calculateLedger(ledgerFor(values));
  assert.deepEqual(people.map(person => person.balance), values);
  assert.ok(transfers.length <= greedy.length);
  const remaining = new Map(people.map(person => [person.id, person.balance]));
  for (const { from, to, amount } of transfers) {
    assert.ok(Number.isSafeInteger(amount) && amount > 0);
    assert.ok(remaining.get(from) <= -amount && remaining.get(to) >= amount);
    remaining.set(from, remaining.get(from) + amount);
    remaining.set(to, remaining.get(to) - amount);
  }
  assert.ok([...remaining.values()].every(value => value === 0));
  return transfers.length;
}

// Independent exhaustive oracle: try clearing one balance against every
// opposite-sign partner, allowing that partner to switch sides. No subset DP.
function bruteForce(values) {
  const [first, ...rest] = values.filter(Boolean);
  if (!first) return 0;
  let minimum = Infinity;
  for (let i = 0; i < rest.length; i++) {
    if (first * rest[i] >= 0) continue;
    const after = rest.slice();
    after[i] += first;
    minimum = Math.min(minimum, 1 + bruteForce(after));
  }
  return minimum;
}

test("the five-person example needs three payments instead of four", () => {
  const example = comparisonExample();
  const original = structuredClone(example);
  const { transfers, greedy, total } = calculateLedger(example);
  assert.equal(total, 200000);
  assert.equal(greedy.length, 4);
  assert.equal(transfers.length, 3);
  assert.deepEqual(calculateLedger(example).transfers, transfers);
  assert.deepEqual(example, original);
});

test("preview gives the same remainder to the same people as the saved ledger", () => {
  const group = demoLedger();
  const participants = ["linh", "minh", "an"];
  const preview = splitShares(120001, participants);
  assert.deepEqual(preview.map(item => item.share), [40001, 40000, 40000]);
  group.expenses = [{ id: "x", title: "Lunch", amount: 120001, payerId: "vy", participants: [...participants].reverse() }];
  const { people } = calculateLedger(group);
  assert.deepEqual(people.slice(0, 3).map(({ id, share }) => ({ id, share })), preview);
  assert.deepEqual(splitShares(1, participants).map(row => row.share), [1, 0, 0]);
  assert.throws(() => splitShares(1, []));
  assert.throws(() => splitShares(1.5, participants));
});

test("empty, balanced and single-creditor groups do not need a subset search", () => {
  assert.equal(checkPlan([]), 0);
  assert.equal(checkPlan([0, 0, 0]), 0);
  assert.equal(checkPlan([0, 6, -1, -2, -3]), 3);
});

test("twelve members and balances above 32 bits keep exact amounts", () => {
  const units = [-8, -7, -5, 12, 8, -8, -7, -5, 12, 8, -2, 2];
  const amounts = units.map(n => n * 500_000_000);
  assert.equal(checkPlan(amounts), 7);
  assert.equal(checkPlan(amounts.reverse()), 7);
  assert.throws(() => calculateLedger(ledgerFor(Array(13).fill(0))), /12 people/);
});

test("every balanced vector of length 2–6 over [-4, 4] agrees with exhaustive search", t => {
  let cases = 0;
  function enumerate(values, sum, left) {
    if (left === 1) {
      if (Math.abs(sum) > 4) return;
      const vector = [...values, sum === 0 ? 0 : -sum];
      assert.equal(checkPlan(vector), bruteForce(vector), JSON.stringify(vector));
      cases++;
      return;
    }
    for (let v = -4; v <= 4; v++) enumerate([...values, v], sum + v, left - 1);
  }
  for (let n = 2; n <= 6; n++) enumerate([], 0, n);
  t.diagnostic(cases + " ordered balance vectors checked");
  assert.equal(cases, 37171);
});
