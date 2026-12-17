# SplitLedger

SplitLedger is a browser app for splitting group expenses in Vietnamese đồng. Add members, record who paid, select who shares each expense, and see suggested payments to settle balances.

[Open SplitLedger](https://phonghoccode2711.github.io/split-ledger/) · [Settlement algorithm](docs/ledger.js) · [Tests](tests/ledger.test.js)

[![SplitLedger sample trip with a group expense list, suggested payments and each member's balance](screenshots/ledger.png)](https://phonghoccode2711.github.io/split-ledger/)

## Try a split

1. Open the [demo](https://phonghoccode2711.github.io/split-ledger/). The first visit starts with a sample trip to Da Lat.
2. Add an expense for **120,001 ₫**. Choose **Minh** as the payer and split it among three members. Their shares come to **40,001 ₫**, **40,000 ₫** and **40,000 ₫**.
3. Check the suggested payments, then reload to see the saved group. Export a JSON backup and use **Manage group** to restore it.

## Run locally

Serve the files with Python 3, then open [127.0.0.1:8000](http://127.0.0.1:8000).

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

## How settlement works

Every value is a whole number of đồng. When an expense does not divide evenly, the first participants in group order receive one additional đồng each until the remainder is allocated. That keeps the sum of the shares equal to the original expense.

Each person’s balance is the amount they paid minus their share. The settlement pass sorts debtors and creditors by balance magnitude and repeatedly transfers the smaller of a remaining debt and credit. Each transfer clears at least one remaining balance. With `p` people who have a nonzero balance, the pass uses at most `p - 1` transfers. It computes a valid settlement without searching for the global minimum number of payments.

## Data and scope

The app stores one group in the current browser. It validates imported backups and asks for confirmation before replacing a group. A member can be removed once they have no expenses. It supports up to 12 members and 200 expenses and uses a single currency. Payments are suggestions to settle outside the application.

## Verify

Run `node --test` with Node.js 22 or later. Tests cover remainder allocation, zero-sum settlement, a payer excluded from the split and invalid backups. The browser demo has been checked for creating, editing and deleting expenses, persistence, backup restore and a narrow layout.

`docs/ledger.js` implements validation and settlement. `docs/app.js` handles the forms, local storage and backups. This portfolio project was built with Codex assistance.
