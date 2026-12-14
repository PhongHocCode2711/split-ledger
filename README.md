# SplitLedger

SplitLedger is a browser app for splitting group expenses in Vietnamese đồng. Add members, record who paid, select who shares each expense, and see suggested payments to settle balances.

**JavaScript · Integer arithmetic · Local storage · JSON backup**

![SplitLedger sample trip with a group expense list, suggested payments and each member's balance](screenshots/ledger.png)

## Try it locally

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [127.0.0.1:8000](http://127.0.0.1:8000). The first visit starts with a sample trip to Da Lat.

1. Add an expense for **120,001 ₫**. Choose **Minh** as the payer and split it among three members.
2. Check the balances and suggested payments, then reload to see the saved group.
3. Export the JSON backup. In **Manage group**, restore a backup or start an empty group. Replacing a group requires confirmation.

## How settlement works

Every value is a whole number of đồng. When an expense does not divide evenly, the first participants in group order receive one additional đồng each until the remainder is allocated. That keeps the sum of the shares equal to the original expense.

Each person’s balance is the amount they paid minus their share. The settlement pass sorts debtors and creditors by balance magnitude and repeatedly transfers the smaller of a remaining debt and credit. Each transfer clears at least one remaining balance. With `p` people who have a nonzero balance, the pass uses at most `p - 1` transfers. It computes a valid settlement without searching for the global minimum number of payments.

## Data and scope

The app stores one group in the current browser. It validates imported backups before offering to replace the saved group. A member can be removed once they have no expenses. It supports up to 12 members and 200 expenses and uses a single currency. Payments are suggestions to settle outside the application.

## Verify

Run `node --test` with Node.js 22 or later. Tests cover remainder allocation, zero-sum settlement, a payer excluded from the split and invalid backups. The browser demo has been checked for creating, editing and deleting expenses, persistence, backup restore and a narrow layout.

`docs/ledger.js` implements validation and settlement. `docs/app.js` handles the forms, local storage and backups. This portfolio project was built with Codex assistance.
