import assert from "node:assert/strict";
import test from "node:test";
import { calculateLedger, demoLedger, parseAmount, validateLedger } from "../docs/ledger.js";

test("rounded shares sum to the original amount and follow member order", () => {
  const demo = demoLedger();
  demo.expenses = [{ id: "x", title: "Snack", amount: 10, payerId: "vy", participants: ["vy", "an", "minh"] }];
  const { people, total } = calculateLedger(demo);
  assert.equal(total, 10);
  assert.deepEqual(people.map(person => person.share), [0, 4, 3, 3]);
  assert.deepEqual(people.map(person => person.balance), [0, -4, -3, 7]);
});

test("every suggested transfer clears debt without rounding or self-payments", () => {
  const { people, transfers, total } = calculateLedger(demoLedger());
  assert.equal(total, 2_565_000);
  assert.equal(people.reduce((sum, person) => sum + person.share, 0), total);
  const remaining = new Map(people.map(person => [person.id, person.balance]));
  for (const { from, to, amount } of transfers) {
    assert.ok(amount > 0 && Number.isSafeInteger(amount));
    assert.notEqual(from, to);
    remaining.set(from, remaining.get(from) + amount);
    remaining.set(to, remaining.get(to) - amount);
  }
  assert.deepEqual([...remaining.values()], [0, 0, 0, 0]);
  assert.ok(transfers.length <= people.length - 1);
});

test("payers may cover a group they do not participate in", () => {
  const demo = demoLedger();
  demo.expenses = [{ id: "x", title: "Admission", amount: 1200, payerId: "linh", participants: ["minh"] }];
  assert.deepEqual(calculateLedger(demo).transfers, [{ from: "minh", to: "linh", amount: 1200 }]);
  demo.expenses[0].participants = ["linh"];
  assert.deepEqual(calculateLedger(demo).transfers, []);
});

test("backup validation rejects duplicates, unknown people, decimal amounts and oversized files", () => {
  const broken = demoLedger();
  broken.expenses[0].participants.push("none");
  assert.throws(() => validateLedger(broken), /participant/);
  broken.expenses[0].participants.pop();
  broken.members[1].name = " LINH ";
  assert.throws(() => validateLedger(broken), /unique/);
  assert.throws(() => parseAmount("100.50"), /whole/);
  assert.throws(() => parseAmount("0"), /between/);
  assert.throws(() => parseAmount("1000000001"), /between/);
  assert.equal(parseAmount(" 230000 "), 230000);
  const extra = demoLedger();
  extra.expenses = Array(201).fill(extra.expenses[0]);
  assert.throws(() => validateLedger(extra), /200 expenses/);
});
