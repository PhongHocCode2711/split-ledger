# SplitLedger

SplitLedger splits bills in Vietnamese đồng and finds the fewest transfers needed to settle a group of up to 12 people. Preview each share before saving an expense and compare two payment plans side by side.

[Compare plans](https://phonghoccode2711.github.io/split-ledger/#five-friends) · [Settlement algorithm](docs/ledger.js) · [Tests](tests/)

## Can five friends settle up in three transfers?

In the [five-person example](https://phonghoccode2711.github.io/split-ledger/#five-friends), An owes 80,000 ₫, Bao owes 70,000 ₫ and Chi owes 50,000 ₫. Dung should receive 120,000 ₫ and Ha should receive 80,000 ₫.

Taking the largest debt and credit first splits Bao’s payment across two people. Matching An with Ha instead lets Bao and Chi pay Dung directly. That gives **three transfers**, the minimum because all three debtors must pay at least once.

[![The same 200,000 ₫ settles in four transfers with largest first and three with the optimal plan](screenshots/comparison.png)](https://phonghoccode2711.github.io/split-ledger/#five-friends)

## Try a split

1. Open the [demo](https://phonghoccode2711.github.io/split-ledger/). The first visit starts with a sample trip to Da Lat.
2. Add an expense for **120,001 ₫**. Choose **Minh** as the payer and select three participants. Before saving, check their shares of **40,001 ₫**, **40,000 ₫** and **40,000 ₫**.
3. Select **Compare plans** to check your own balances. Switching to the example leaves your group unchanged. Export a JSON backup and use **Manage group** to restore it.

[![The Da Lat trip ledger, suggested transfers and remaining balances](screenshots/ledger.png)](https://phonghoccode2711.github.io/split-ledger/)

## Run locally

Serve the files with Python 3, then open [127.0.0.1:8000](http://127.0.0.1:8000).

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

## How settlement works

Every value is a whole number of đồng. When an expense does not divide evenly, the first participants in group order receive one additional đồng each until the remainder is allocated. That keeps the sum of the shares equal to the original expense.

Each balance is the amount paid minus the person's share. Ignore zero balances and let `n` be the number of remaining people.

1. Sort debtors and creditors once by the size of their balances. Match them in order, clearing at least one balance on each transfer. If the count equals the larger of the two lists' lengths, the plan is already optimal.
2. Otherwise, use subset dynamic programming to find the largest number of disjoint groups that each sum to zero. For each subset `S`, choose the last member `i` that maximizes `cuts[S without i]`. Add one cut whenever the sum of `S` is zero. Following the stored choices backward recovers the groups.
3. Settle each group separately. Keep the original order if the two plans tie.

**Why this works.** A group of `k` people whose balances sum to zero can settle in at most `k − 1` payments. Conversely, every connected component of a valid payment graph sums to zero and needs at least `k − 1` edges. Any partition into zero-sum groups can be placed in sequence, with a zero prefix sum after each group. Maximizing these cuts therefore gives the minimum payment count, `n − cuts[all]`.

The search takes **O(n · 2ⁿ) time** and **O(2ⁿ) space**. At the group limit it considers at most 4,096 subsets.

## Data and scope

The app stores one group in the current browser. It validates imported backups and asks for confirmation before replacing a group. A member can be removed once they have no expenses. It supports up to 12 members and 200 expenses and uses a single currency. Payments are suggestions to settle outside the application.

## Verify

Run `node --test` with Node.js 22 or later. The [optimization tests](tests/optimization.test.js) compare the solution against independent exhaustive search for **37,171 ordered balance vectors**. These cover every zero-sum vector of length 2 through 6 with integer entries from −4 through 4. Each plan must also clear all balances using positive whole amounts. Separate tests cover 12 members, large amounts, remainder allocation and [invalid backups](tests/ledger.test.js).

For browser checks, install Playwright locally and run the script from the repository root.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tools/check-ui.mjs
```

The [browser checks](tools/check-ui.mjs) use isolated sessions at widths of 1,280, 390 and 320 pixels. Pass `--live` to test GitHub Pages or `--screenshots` to refresh the README images.

This portfolio project was built with Codex assistance.
