# Akane POS test suite

แก้จาก baseline `59bc394137163701cbc8fb003cd855a85ad8e183` ของ Akane_Pos_Web วันที่ 2 ธันวาคม 2569 (Asia/Bangkok)

## รัน automated tests

ใช้ Node.js 22 ขึ้นไปและ npm:

```sh
npm ci --ignore-scripts
npm test
```

`npm test` อ่าน inline JavaScript จาก `index.html`/`login.html` จริง แล้วรันด้วย Node test runner และ JSDOM โดยไม่เปลี่ยน business logic เพื่อให้ทดสอบผ่าน ผลออกที่ `tests/results/latest.json`, `tests/TEST-CASES.md` และ `tests/results/function-exercise.json` ถ้าเจอ defect จะ exit 1 ตามจริง ไม่มีการ skip หรือลด assertion เพื่อให้เป็นสีเขียว

ฐานข้อมูลทดสอบเป็น in-memory adapter สำหรับ Firestore API ที่มี snapshot, atomic commit, transaction read-before-write, serialized transactions, error injection และ batch writes ไม่ใช้ Firebase project ของร้าน ไม่ส่งข้อมูลไป Google Sheets หรือธนาคาร JSDOM ไม่โหลด external scripts/images; fetch ถูกแทนด้วยตัวบันทึก request

Test case แต่ละ ID มี Arrange/Act/Assert ใน `site.test.cjs` พร้อม shared fixtures และขั้นตอนเตรียมข้อมูลใน `harness.cjs` ผล FAIL ที่รู้แล้วเชื่อมกับ DEF ID ใน `DEFECTS.md` ทดสอบ negative cases จากพฤติกรรมที่ควรปลอดภัยต่อยอดเงิน/สต็อกและข้อกำหนดของหน้าที่มีอยู่ ไม่ใช่การยืนยันว่า backend เปิดสิทธิ์ทั้งหมด

## รัน browser acceptance ผ่าน CUA

```sh
npm run test:browser-fixture
```

server ผูกเฉพาะ `127.0.0.1:8775` เอา Firebase module และ session redirect ออกจาก fixture สำเนา และปิด Google Sheets export ไม่แก้ `index.html` ต้นฉบับ เลือกบัญชี TEST ACCOUNT ONLY และใช้ข้อมูลสังเคราะห์ กดยืนยันเงินสด/ลบออเดอร์ใน fixture ไม่กระทบร้านจริง

`browser-acceptance.mjs` เป็น automated scenario สำหรับ **cua_repl runtime** ไม่ใช่ Node/Playwright ที่เปิด browser เอง อ่าน CUA browser/viewport/file-upload documentation ก่อน จาก CUA session ที่เริ่มแล้ว:

```js
const suite = await import('file:///ABSOLUTE_REPO_PATH/tests/browser-acceptance.mjs');
const fs = await import('node:fs/promises');
const assert = (await import('node:assert/strict')).default;
await suite.runBrowserAcceptance({
  cua, agent, fs, assert,
  resultDir: '/ABSOLUTE_REPO_PATH/tests/results',
  coverPath: '/ABSOLUTE_REPO_PATH/tests/fixtures/cover.png'
});
```

ทดสอบผ่าน browser UI และอ่าน DOM เพื่อ assertion เท่านั้น ไม่มีการเรียก business functions จาก page evaluate ผลและภาพอยู่ที่ `tests/results/browser.json` และไฟล์ `.jpg` viewport ถูก reset ใน finally

## ขอบเขตและข้อจำกัด

- DOM integration และ business logic: login/logout, animation, tabs, cloud subscription/error, POS search/filter/cart, cash/QR payload, product CRUD/crop, bundle CRUD/cover/stock, category/seller management, orderingด้วย mouse/touch/keyboard, accounts, reports, notes, CSV, delete/restore, concurrency และ stress cases
- Browser acceptance: mixed sale → report → note → delete/restore, focus defect, image decode/compression/save/remove, viewport desktop/1024×768/390×844
- Function exercise เป็นจำนวน named top-level functions ที่ถูกเรียก ไม่ใช่ branch/statement coverage และไม่เท่ากับรับประกันไม่มีบั๊ก; nested `option` และ `addOption` ใช้ผ่าน parent functions แต่ไม่ได้ instrument แยก
- ภาพ/Canvas/QR renderer และ Chart.js ถูก mock ใน Node; browser acceptance ใช้ browser Canvas, QRious และ Chart.js จริงผ่าน CDN
- Firestore จริง, Security Rules, authentication server, transaction retry/offline persistence, Google Sheets endpoint acknowledgement, mobile banking scan/payment, physical iPad/iPhone/Safari ยังไม่ทดสอบ การตรวจสิทธิ์และการโอนเงินจริงต้องใช้ staging/บัญชีทดสอบของเจ้าของ
- Stress tests เป็น JSDOM บนเครื่องนี้ ไม่ใช่การวัด FPS, Core Web Vitals หรือ performance ของอุปกรณ์จริง

แก้ DEF-02–DEF-12 ใน index.html แล้ว; login.html และกระบวนการล็อกอินคงเดิมตามคำขอผู้ใช้ `npm run test:security` เก็บ known failure DEF-01 ไว้ต่างหาก ไม่รวมใน functional suite

## QR compatibility และภาพที่แสดงจริง

QR-SAFE-01 ตรวจห้าฟังก์ชันสร้าง QR และ script URLs ให้ตรง baseline ทุกไบต์; เปรียบเทียบ payload 81 ชุดและตรวจ TLV/CRC แยก ตัว API/library ไม่เปลี่ยน

หลังรัน fixture ให้เรียก `capturePaymentQRs` จาก `capture-payment-qr.mjs` ภายใน CUA โดยส่ง cua, assert, fs, resultDir และ url ของ fixture เพื่อเก็บสี่ภาพ QR: ปกติ, refresh, เปลี่ยนผู้รับ, สลับเงินสดกลับ QR (สลับซ้ำ 5 รอบ) แล้วรัน `npm run test:qr-scan` ถอดภาพด้วย jsQR และเปรียบเทียบผู้รับ/ยอด/ข้อมูลกับ generator เดิม ไฟล์ JPG ถูก gitignore ให้ capture ใหม่บนเครื่องทดสอบ

ผลล่าสุด: 163/163 Node, 9/9 browser และ 4/4 QR screenshot decode ผ่านทั้งหมด การถอด QR ไม่ใช่การโอนเงินจริงหรือการยืนยันแอปธนาคาร และ viewport emulation ไม่ใช่ Safari บน iPad จริง
