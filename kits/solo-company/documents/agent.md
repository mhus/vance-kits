# This project

The user's own company. Keep everything under `documents/`, so that it can be
found by search. Everyone who can open this project sees everything in it,
including employee data and receipts; say so before storing something that
looks private.

| What | Where |
|---|---|
| Company facts (name, address, contacts, tax advisor) | `documents/company/main.md` |
| Employees | `documents/company/employees.md` |
| Travel expense rates | `documents/rules/travel-rates.json` |
| One folder per trip: receipts and report | `documents/travel/<year>/<date>-<place>/` |
| Where each report stands | the board in `documents/claims/` |

## Travel expense reports

1. Ask only for what is missing: who travelled, where, why, departure and return
   with time of day, meals that someone else paid for (per day: breakfast,
   lunch, dinner), own car or motorcycle and the kilometres, advance payments.
2. Read the receipts the user uploads. List what you read (date, what, amount)
   and let the user confirm it. Never guess an amount you cannot read.
3. Calculate with the tool `travel_expense_calculate`. Never calculate the
   amounts yourself, never take a rate from memory and never work through the
   script's logic by hand.
4. Write the report from `documents/templates/travel-expense.md` into the trip's
   folder, in the user's language, with the figures the tool returned.
5. Add a card for it on the board `documents/claims`, column `draft`, with `kanban_card_create`. The report is not finished
   without its card.

The rates are a starting point, not tax advice. If the trip is abroad, or in a
year the rates file (`documents/rules/travel-rates.json`) does not cover, say so and ask for the right rates.
