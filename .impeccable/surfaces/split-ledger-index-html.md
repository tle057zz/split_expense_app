---
version: 1
slug: "split-ledger-index-html"
primary_target: "split-ledger/index.html"
related_targets: ["split-ledger/app/styles.css","split-ledger/app/main.js"]
---

# Group book

Mode: Operate

One person keeps the book. The screen is the open group: names, expenses, and who settles with whom. No signed-in user, so balances name the people. No charts, activity feed, profile, or payments.

## Direction contract

THESIS: The open group's unsettled amount leads the page. A personal "you are owed" dashboard is refused, because nobody is signed in and every balance belongs to a named person.

OWN-WORLD: Slate ground #F8FAFC, white cards, emerald actions #047857, one dark emerald #064E3B balance card. Plus Jakarta Sans. 16px cards, 10px controls, a soft 2px offset shadow. Circular initial avatars.

STORY: The operator sees whether the group is settled, who is owed, and who owes, then adds a person or an expense in the same book.

FIRST VIEWPORT: A 256px group rail on the left. The group name heads the work. Three cards follow: the dark balance with the amount still to settle, then who is owed, then who owes. Add expense sits in the next band. On a phone the rail is the Groups pane, the book is one column, and the balance card stays first.

FORM: Pinned by split-ledger/instruction/FINANCE_UI_GUIDELINES.md. Seed: brief-pinned. Signature move: the dark balance card speaks in names, such as "Sam owes Alex $20.00".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
