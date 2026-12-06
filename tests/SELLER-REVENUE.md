# Seller revenue report — 6 December 2026

The report reads existing order history and the product `person` field. It does not migrate, update, or delete existing Firestore documents.

- Singles: recorded sale price × recorded quantity, attributed to the product's current owner.
- Bundles: recorded bundle sale amount divided equally among distinct owners of the recorded component products. Multiple products/quantities from one owner count as one owner.
- Deleted products: use an owner recorded in the old order if available; otherwise show an unassigned amount instead of dropping it.
- Integer satang allocation keeps seller totals equal to recorded order totals. Odd satang are distributed deterministically. If item prices do not reconcile to the recorded total, allocate that recorded total proportionally and display a note.
- Seller names open a read-only breakdown by order and sale line.
- Current ownership changes affect this report, as requested. Historical order recipes and prices are not replaced by current recipes/prices.

Validation:

- 181/181 Node/JSDOM functional tests pass, including 18 new SELLER tests.
- 9/9 existing CUA browser acceptance cases pass.
- 5/5 seller CUA browser checks pass: 130-baht mixed sale → 85/45 owner allocation, drill-down, tablet/mobile containment, deletion recalculation (isolated fixture only).
- SELLER-11 checks report/detail rendering makes no database writes and does not mutate products, sales history, or stored documents.
- The runtime diff only adds report markup/functions and one render call. Checkout, stock transactions, deletion logic, login, QR API/library and generator code are unchanged. Existing QR compatibility tests pass.

Run `npm test`; for the UI scenario run the isolated fixture then call `testSellerReport` from `seller-browser.mjs` inside the documented CUA runtime. Do not point mutation scenarios at production.

Production verification is read-only. No real sale or order deletion is performed for this feature.
