# Customer payment display

Implementation: `customer-display.js`, `customer.html`, checkout hooks in `index.html`.

- Open **QR ลูกค้า** at the top of the cart. Open its link on the second device (or scan the pairing QR). Keep that screen open.
- Checkout sends the exact existing PromptPay payload, amount and receiver name; no product images/catalog are synchronized.
- Same-browser delivery uses BroadcastChannel; different devices use one Firestore document subscription. No network polling and no writes on product keypresses. Pending updates are coalesced.
- Only active checkout sends a heartbeat every 10 seconds. Payment display expires after 30 seconds without fresh data. Offline, cached or backgrounded customer screens hide their QR.
- To switch cashier devices, cancel any active checkout first. On the new cashier use **QR ลูกค้า → เปลี่ยนเครื่องคีย์ ใช้จอลูกค้าเดิม**, paste the previous display link and connect. An old controller cannot overwrite a claimed display.
- Display is read-only. Only the existing cashier transaction confirms a sale or deducts stock. There is no automatic bank transfer verification.

## Automated and browser validation

`npm test` runs 231 existing regression cases and 21 customer-display cases. New tests cover coalescing, exclusive controller, transaction failure/recovery, original payload equality, refresh/cash/cancel, successful versus failed sale, cache/offline, out-of-order delivery and ownership change.

`node tests/customer-browser-server.cjs` serves isolated cashier/customer pages on port 8793; no production Firebase module is used. Browser acceptance: open two pages, send promotion checkout THB90, verify receiver and amount, switch cash and cancel. Actual screenshot QR decoded with jsQR and compared byte-for-byte to the unchanged original generator (`results/customer-display-scan.json`). No bank transfer was made.

Production connectivity check created only an empty temporary customer-display test room and verified read/write permission. No real products, stock, orders or event history were changed.

## Final device checks

On iPad and phone on separate connections: pair the phone display; open checkout; check receiver and amount in banking scanner without transferring; change account and refresh; cancel and verify QR disappears; repeat with phone cashier and iPad display. Disconnect display network to verify QR hides; reconnect to recover the current checkout. Real device/mobile-network latency and a live bank transfer require the user's devices and bank app; automated tests cannot establish those timings.

## Payment feedback update

The customer heading now uses the event name in both payment and success states. Success is published only after the order/stock transaction commits, without an intermediate idle update or blocking success alert. The cashier sees a non-blocking toast and immediate saving feedback. Independent event checks and stock reads run concurrently within the same guarded transaction. Added tests verify these behaviors and preservation of newer display updates when an older in-flight write fails.

Success text returns to the waiting screen after 60 seconds using a local timer. Duplicate snapshots retain the original deadline. New checkout frames cancel the timer; offline/background handling keeps its safety messages. Four fake-clock cases validate exact timing and races without waiting or changing cloud data.
