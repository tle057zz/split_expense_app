# Split Ledger — 10-week plan

One person keeps the book. That person types three things and nothing else is entered by anyone else:

1. The name list of people in a group.
2. The expense detail: what it was, the amount, and the date.
3. Who paid, chosen from those names.

Everyone else is a name on the list, not an account. The first usable version is only this entry. Later weeks calculate splits, balances, and repayments from those same three inputs. Shared logins stay out of these ten weeks.

The project folder is `split-ledger/`. The reported name is SplitFlow. Week 1 requirements are in `week-1-requirements.md`. The local skeleton is `index.html`, with `app/`, `domain/`, `data/`, and `tests/` on disk. The directories below are the full layout. Balances, recurring bills, settlements, history, and CSV export are later weeks.

## Who it is for

The operator is the housemate, partner, or friend who already keeps the list. They do not ask the others to open the app. Success for the first version is a saved group of names, an expense with its detail, and a record of which name paid.

## What these ten weeks include

- **Flexible expense splitting.** Equal splits, exact amounts, percentages, or shares. More than one payer on a single expense.
- **Debt simplification.** Fewer payments between people, while the same net balances still clear.
- **Recurring bills.** Weekly, fortnightly, monthly, and yearly, for rent, utilities, and similar bills.
- **Groups and non-group IOUs.** Expenses inside a group, and one-off debts with a person who may also belong to other groups.
- **Settlement tracking and export.** Cash or external repayments, edit history, restore deleted items, CSV export.

Money is stored in integer minor units (cents). Splits must add up to the expense total. Rounding is deterministic.

## What these ten weeks leave out

Accounts, invitations, and two people editing the same book at once. Week 10 writes the migration plan for that. It does not ship it.

The app records that a repayment happened in cash or in some other service. It does not move the money.

The language and framework stay open until the [Free App Store build page](https://freeappstore.online/build-with-ai) states what it will host. Week 1 locks that choice before screens are built. The domain folders below do not depend on that choice.

## Folder structure

```text
split-ledger/
├── 10-week-plan.md       This plan
├── .readme               Short product note
├── app/                  Screens and workflows for entering and reviewing activity
├── domain/
│   ├── expenses/         Amounts, payers, and split rules
│   ├── groups/           Participants, groups, and direct IOUs
│   ├── balances/         Net balances and suggested repayments
│   ├── recurring/        Schedules and generated occurrences
│   ├── settlements/      Cash and external repayments
│   └── history/          Changes, deletions, and restoration
├── data/                 Storage and migrations
├── export/               CSV generation
└── tests/                Calculation and workflow tests
```

## Week 1 — Name list for one group

Confirm the Free App Store language and framework, then store one group and the names the operator types into it.

**Done when:** one person can enter a list of names, close the app, and open it to the same list.

## Week 2 — Expense detail and who paid

On that group, the same person enters an expense: a description, an amount in cents, a date, and which name paid. The payer must be one of the names already on the list. The expense is split equally across that list. Show the expenses for the group.

**Done when:** an expense shows its detail and the name who paid, the equal shares add up to the amount, and the expense is still there after a restart.

## Week 3 — Flexible splits and multiple payers

Add exact amounts, percentages, and shares. Allow more than one payer on the same expense.

**Done when:** payer contributions add up to the expense total, participant shares add up to the expense total, invalid totals are rejected, and the same inputs always round the same way.

## Week 4 — Groups and direct IOUs

A participant is one person, reused across groups. A direct IOU is a debt that does not belong to a group. A person can be in several groups and in a direct IOU at the same time. Offer a per-person view as well as a per-group view.

**Done when:** the same person can appear in two groups and one direct IOU, and each entry stays in the context where it was created.

## Week 5 — Balances and debt simplification

Calculate net balances inside a group. Suggest a smaller set of payments that clears those balances.

**Done when:** the suggested payments settle the original nets, and the number of transfers drops wherever a shorter settlement exists.

## Week 6 — Settlements

Record a full or partial repayment made in cash or through an external service. The outstanding balance changes by the amount recorded.

**Done when:** a partial repayment reduces what is owed by that amount, and a repayment equal to the balance clears it.

## Week 7 — Recurring bills

Schedule an expense weekly, fortnightly, monthly, or yearly. Define what happens on a month-end date that does not exist in a shorter month. Generate each due occurrence once.

**Done when:** reopening the app or running generation again does not create a second copy of an occurrence that was already created.

## Week 8 — History, delete, and restore

Keep an edit history. Deleting an expense, IOU, or settlement hides it and keeps it restorable. Restoring it puts the same entry back.

**Done when:** each change is visible in the history, and delete plus restore recalculates balances without duplicating the entry.

## Week 9 — CSV export

Export expenses, splits, payer contributions, and repayments for a selected ledger.

**Done when:** the rows match that ledger, and names that contain commas or quotes open correctly in a spreadsheet.

## Week 10 — Single-operator release, then the multi-user plan

Run one complete scenario: people and a group, an unequal multi-payer expense, a direct IOU, a simplified settlement, a recurring bill, a deletion and restore, and a CSV export.

Write the next-phase plan only: accounts, linking a participant to an account, invitations, and who may edit a group. Do not build shared login in this week.

**Done when:** that scenario passes, and the next-phase note covers accounts, participant-to-account linking, invitations, and group permissions.
