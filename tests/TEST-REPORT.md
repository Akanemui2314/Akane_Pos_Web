# Test report — functional bug fixes

วันที่ 6 ธันวาคม 2569 (Asia/Bangkok)

## ผลทดสอบหลังแก้

- Audit baseline: 59bc394137163701cbc8fb003cd855a85ad8e183
- Tested index.html SHA-256: 99eb205e074eb685e3f65d8791ca1cd387ba1c3e2c94d9e10567aace28fac443
- Node/JSDOM: 181/181 PASS; 0 FAIL; 0 SKIP
- Browser acceptance: 9/9 PASS
- QR screenshot decoding: 4/4 PASS
- DEF-02–DEF-12 แก้แล้วและผ่าน regression tests; DEF-01 ล็อกอินไม่แก้ตามคำขอผู้ใช้ แยก known failing assertion เป็น test:security ไม่รวมในจำนวน functional tests

| Functional area | Cases | PASS | FAIL |
|---|---:|---:|---:|
| Login | 7 | 7 | 0 |
| Login animation | 3 | 3 | 0 |
| Navigation | 1 | 1 | 0 |
| Cloud | 7 | 7 | 0 |
| Storefront | 6 | 6 | 0 |
| Cart | 8 | 8 | 0 |
| Checkout | 14 | 14 | 0 |
| PromptPay | 4 | 4 | 0 |
| Inventory | 13 | 13 | 0 |
| Ordering | 8 | 8 | 0 |
| Categories | 7 | 7 | 0 |
| Sellers | 8 | 8 | 0 |
| Images | 8 | 8 | 0 |
| Bundles | 14 | 14 | 0 |
| Accounts | 6 | 6 | 0 |
| Reports | 7 | 7 | 0 |
| Order notes | 4 | 4 | 0 |
| Export | 4 | 4 | 0 |
| Restore stock | 8 | 8 | 0 |
| Concurrency | 2 | 2 | 0 |
| Stability | 3 | 3 | 0 |
| Checkout regression | 3 | 3 | 0 |
| Stock regression | 2 | 2 | 0 |
| Accounts regression | 4 | 4 | 0 |
| Reports regression | 1 | 1 | 0 |
| Export regression | 1 | 1 | 0 |
| Inventory regression | 1 | 1 | 0 |
| QR compatibility | 7 | 7 | 0 |
| Seller revenue | 18 | 18 | 0 |
| Viewport | 2 | 2 | 0 |

## QR compatibility

ห้าฟังก์ชันสร้าง QR และ URL ของ library ตรง baseline ทุกไบต์ เปรียบเทียบ payload 81 ชุด ตรวจ TLV/CRC และถอดภาพ QR ที่แสดงจริงด้วย jsQR ผู้รับ/ยอด/THB ตรงกับ generator เดิมทั้งกรณีปกติ โหลด QR ใหม่ เปลี่ยนบัญชี และสลับกลับจากเงินสด (สลับซ้ำ 5 รอบ) ไม่ได้โอนเงินจริงหรือทดสอบกับ mobile banking

| Screenshot | Result | Amount |
|---|---|---|
| qr-default.jpg | PASS | 130.00 |
| qr-refreshed.jpg | PASS | 130.00 |
| qr-changed-receiver.jpg | PASS | 130.00 |
| qr-back-from-cash.jpg | PASS | 130.00 |

## Browser acceptance

ทดสอบ CUA Chromium ด้วยข้อมูลสังเคราะห์: เงินสด ยอดทอน เซ็ต+สินค้าเดี่ยว รายงาน โน้ต ลบออเดอร์คืนสต็อก รูปปก และ payment focus ที่ desktop/tablet1024×768/mobile390×844

| Case | Result | Description |
|---|---|---|
| BROWSER-01 | PASS | Payment focus and basket total remain consistent |
| BROWSER-02 | PASS | Mixed basket cash sale reports physical units |
| BROWSER-03 | PASS | Save and display order note |
| BROWSER-04 | PASS | Expand historical bundle contents |
| BROWSER-05 | PASS | Delete restores underlying stock |
| BROWSER-06 | PASS | Tablet viewport contains checkout footer |
| BROWSER-07 | PASS | Mobile viewport does not overflow horizontally |
| BROWSER-08 | PASS | Decode/compress/save image and maintain 3:2 preview |
| BROWSER-09 | PASS | Remove saved bundle cover |

## เสถียรภาพ

| Check | Result | Duration ms |
|---|---|---:|
| สลับแท็บซ้ำ100รอบไม่เพิ่ม subscription หรือเกิด error | PASS | 271.1 |
| render สินค้า500รายการและค้นหาถูกต้อง | PASS | 305.9 |
| render รายงานออเดอร์1000รายการคำนวณยอดไม่คลาดเคลื่อน | PASS | 433.3 |

Named top-level functions exercised: 101/101. เป็น function exercise ไม่ใช่ statement/branch coverage 100%

## ขอบเขตและหลักฐาน

- ฐานข้อมูลเป็น in-memory atomic/serialized Firestore adapter; ไม่ใช่ production contention/retries หรือ Security Rules validation
- Viewport emulation ไม่ใช่ iPad/Safari จริง; ยังไม่ได้วัด Core Web Vitals/FPS หรือ offline/network partition จริง
- Google Sheets acknowledgement และการรับเงินผ่านธนาคารจริงยังไม่ยืนยัน
- ไม่แก้ login.html; คงข้อจำกัดล็อกอินตามคำขอผู้ใช้
- [Test cases](TEST-CASES.md), [defect history/status](DEFECTS.md), [runner instructions](README.md)
- [Node results](results/latest.json), [browser results](results/browser.json), [QR scan](results/qr-scan.json)

## Seller revenue addition

ดู [ขอบเขตและผลทดสอบยอดผู้ขาย](SELLER-REVENUE.md) และ [CUA seller results](results/seller-browser.json). QR screenshot captures เป็นหลักฐานเดิมวันที่ 2 ธันวาคม; รอบนี้ตรวจ generator/API compatibility และคงโค้ดชำระเงินเดิมทุกบรรทัด
