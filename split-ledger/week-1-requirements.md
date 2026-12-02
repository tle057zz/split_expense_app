# SplitFlow — Week 1 requirements

Scheduled week: 23 Nov 2026 to 29 Nov 2026. Project folder: `split-ledger`. Working name on the build: SplitFlow.

## This week

Week 1 is requirements and architecture. The build that follows lets one person keep the book. That person enters the names in a group, the expense detail, and who paid. Other people are names on the list, not accounts.

## Users and job

The operator is the housemate, partner, or friend who already tracks the shared spending. The others do not install the app and do not create logins in this release.

## Functional requirements

1. The operator can name a group and enter the list of people in it.
2. The operator can add an expense with a description, an amount, a date, and the person who paid.
3. The payer is chosen from the names already on the list.
4. The expense is split equally across the current name list. Shares are in cents and add up to the amount.
5. Names and expenses remain after the app is closed and opened again.
6. The operator can see, for each name, how much they paid and how much of the bills is theirs.

## Non-functional requirements

- No accounts, invitations, or shared editing in this release.
- Money is stored as integer cents.
- The app records that someone paid. It does not transfer money.
- Invalid amounts, empty names, and a payer who is not on the list are rejected.
- The first local build is plain HTML, CSS, and JavaScript in the browser, so it can be tested before the Free App Store framework is confirmed.

## User stories and acceptance

**Name list.** As the operator, I can enter the people in a group so the book knows who shares the bills.
Acceptance: I enter three names, close the app, and the same three names are there when I open it.

**Expense.** As the operator, I can record what was bought, what it cost, when, and who paid.
Acceptance: the expense shows that detail, the payer is one of the names, and the equal shares add up to the amount.

**Restart.** As the operator, I can come back later and continue the same book.
Acceptance: the group, the names, and the expenses are still stored in the browser.

## Comparison

Splitwise and Tricount both record a group expense, who paid, and how the bill is split, then show balances. Both are built around the group participating. SplitFlow starts with one person typing the names and the expenses, so the first screens are a name list and an expense form. Invites and accounts are a later phase.

## Data model

```text
Group
  id
  name
  members[]: Person

Person
  id
  name

Expense
  id
  description
  amountCents
  date
  paidById
  paidByName
  shares[]: memberId, name, cents
```

An expense stores the payer’s name and each share at the time it is saved, so later edits to the name list do not rewrite old bills.

## Architecture

```text
split-ledger/
  app/        screens: group names, expense form, expense list
  domain/     name list, expense rules, cent splits
  data/       browser storage
  tests/      split and validation checks
```

Later folders, not built this week: balances beyond the simple paid-versus-share summary, recurring bills, settlements, history, and CSV export. Those are weeks 3 to 9 in `10-week-plan.md`.

## Out of scope for the first local test

Unequal splits, multiple payers, debt simplification, recurring bills, direct IOUs, settlement records, edit history, CSV export, and user accounts.
