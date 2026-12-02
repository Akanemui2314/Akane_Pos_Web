# Test run report — Akane POS

วันที่ 2 ธันวาคม 2569 (Asia/Bangkok)

## ผล automated tests

- Source commit: `59bc394137163701cbc8fb003cd855a85ad8e183`
- Source SHA-256: `3b194535404581f0792f7d892f1efa03436add0a0f62e40cb0ccbc217e26df40`
- Node/JSDOM: **145 cases — PASS 133, FAIL 12, SKIP 0**
- CUA browser acceptance: **9 cases — PASS 8, FAIL 1**
- รวม 154 executions: PASS 141, FAIL 13; BROWSER-01 ยืนยัน DEF-04 ซ้ำ จึงมี12ประเด็น ไม่ใช่13defects
- ผล FAIL เก็บไว้จริง; npm test จบด้วย exit1 จนกว่าจะแก้ defect ไม่มี todo/skip กลบปัญหา

| Functional area | Cases | PASS | FAIL |
|---|---:|---:|---:|
| Login | 8 | 7 | 1 |
| Login animation | 3 | 3 | 0 |
| Navigation | 1 | 1 | 0 |
| Cloud | 7 | 5 | 2 |
| Storefront | 6 | 6 | 0 |
| Cart | 8 | 8 | 0 |
| Checkout | 14 | 12 | 2 |
| PromptPay | 4 | 4 | 0 |
| Inventory | 13 | 11 | 2 |
| Ordering | 8 | 8 | 0 |
| Categories | 7 | 7 | 0 |
| Sellers | 8 | 7 | 1 |
| Images | 8 | 8 | 0 |
| Bundles | 14 | 14 | 0 |
| Accounts | 6 | 4 | 2 |
| Reports | 7 | 7 | 0 |
| Order notes | 4 | 4 | 0 |
| Export | 4 | 2 | 2 |
| Restore stock | 8 | 8 | 0 |
| Concurrency | 2 | 2 | 0 |
| Stability | 3 | 3 | 0 |
| Viewport | 2 | 2 | 0 |

## รายการส่งมอบ

- [Test case matrix](TEST-CASES.md) และ Arrange/Act/Assert ที่ [site.test.cjs](site.test.cjs)
- [Defects พร้อมขั้นตอนทำซ้ำ](DEFECTS.md)
- [วิธีรันทดสอบและขอบเขต](README.md)
- [ผล machine-readable](results/latest.json), [browser results](results/browser.json)
- [Automated CUA scenario](browser-acceptance.mjs) และ local fixture server

## ตรวจเสถียรภาพและปริมาณข้อมูล

| Check | Result | Duration บนเครื่องนี้ (ms) |
|---|---|---:|
| สลับแท็บซ้ำ100รอบไม่เพิ่ม subscription หรือเกิด error | PASS | 226.9 |
| render สินค้า500รายการและค้นหาถูกต้อง | PASS | 280.0 |
| render รายงานออเดอร์1000รายการคำนวณยอดไม่คลาดเคลื่อน | PASS | 414.1 |

Concurrency2เคสผ่านในserialized in-memory transaction adapter: ไม่ขายเกินและไม่คืนซ้ำ ไม่ใช่การทดสอบ Firestore contention/retries จริง

## การครอบคลุมฟังก์ชัน

เรียก named top-level functions ของ index.html ได้ 91/91 ฟังก์ชัน; nested helpers option, addOption ใช้ผ่าน parent และไม่ได้ instrument แยก มี tests ของ handleLogin/spawnPhysicsObject/updatePhysics ใน login.html เพิ่มด้วย ตัวเลขนี้เป็น function exercise **ไม่ใช่ statement/branch coverage 100%** และไม่ยืนยันว่า input path ทั้งหมดถูกทดสอบ

## Browser / responsive checks

ทดสอบ Chromium ผ่าน CUA ที่ desktop, 1024×768 และ390×844: เส้นทางขายเซ็ต+สินค้าเดี่ยว รับเงินสด รายงาน โน้ต คืนสต็อก รูปปก3:2และการลบรูป ผ่าน8เคส และพบ focus/ยอดชำระค้าง1เคส ขนาดไอแพด/มือถือเป็นviewport emulation ไม่ใช่เครื่องจริงหรือSafari

| Case | Result | Description |
|---|---|---|
| BROWSER-01 | FAIL | Payment focus and basket total remain consistent |
| BROWSER-02 | PASS | Mixed basket cash sale reports physical units |
| BROWSER-03 | PASS | Save and display order note |
| BROWSER-04 | PASS | Expand historical bundle contents |
| BROWSER-05 | PASS | Delete restores underlying stock |
| BROWSER-06 | PASS | Tablet viewport contains checkout footer |
| BROWSER-07 | PASS | Mobile viewport does not overflow horizontally |
| BROWSER-08 | PASS | Decode/compress/save image and maintain 3:2 preview |
| BROWSER-09 | PASS | Remove saved bundle cover |

## ขอบเขตที่ยังไม่ยืนยัน

- Firestore production/Rules/Firebase Auth server, network partitions, SDK retry/offline persistence
- Google Sheets delivery acknowledgement, QRสแกนกับmobile bankingและการโอนเงินจริง
- Physical iPad/iPhone/Safari, accessibility audit เต็มรูปแบบ และ Core Web Vitals/FPS
- ชุดทดสอบใช้ source/DOM จริง แต่ backend เป็นmock และ Canvas/Chart/QR renderer ในNodeเป็นmock; browser acceptanceใช้rendererจริง

## สถานะโค้ดร้านจริง

ไม่แก้ index.html/login.html และไม่ส่งธุรกรรมไปข้อมูลร้านจริง ชุดทดสอบและรายงานอยู่branchทดสอบแยก เพื่อให้ตรวจdefectก่อนแก้พฤติกรรมจริง
