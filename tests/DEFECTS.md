# Defect report and fixes — 2 ธันวาคม 2569

Audit baseline: `59bc394137163701cbc8fb003cd855a85ad8e183`

## สถานะหลังแก้และทดสอบซ้ำ

DEF-02–DEF-12 แก้แล้วและผ่าน regression assertions ทั้งหมด รวม 163 Node/JSDOM cases, 9 browser acceptance cases และ 4 ภาพ QR ที่ถอดข้อมูลได้จริง ผู้รับ/ยอดตรงกับตัวสร้าง QR เดิม

DEF-01 (ล็อกอินฝั่ง client) **ไม่แก้ตามคำขอผู้ใช้** แยก assertion ไว้ใน `security-not-in-scope.test.cjs` และยัง fail ตามข้อเท็จจริง ไม่รวมใน functional pass count

รายละเอียดด้านล่างเก็บพฤติกรรมก่อนแก้ไว้เป็นประวัติ audit; ภาพและผลล่าสุดใน results เป็นผลหลังแก้แล้ว ระบบล็อกอินและห้าฟังก์ชัน/API สร้าง QR เดิมไม่เปลี่ยน

## ประวัติ audit ก่อนแก้

พบ 12 ประเด็นจาก failed assertions ตามเกณฑ์ด้านล่าง ประเด็นด้าน security เป็นการยืนยันพฤติกรรม client เท่านั้น ยังไม่ได้ตรวจ Firestore Rules; เรื่องโน้ตใน CSV และ empty state เป็นช่องว่างด้านการส่งออก/UX ไม่ใช่ยอดเงินหรือสต็อกเสียหาย

P1 = กระทบยอดเงิน/สต็อกหรือการควบคุมเข้าใช้งาน ควรแก้ก่อน · P2 = ข้อมูลรายงาน/บัญชี/การจัดการไม่ถูกต้อง · P3 = UX/ความครบถ้วนรอง

## DEF-04 — P1: ตะกร้าเปลี่ยน แต่ยอดชำระค้าง

- Tests: PAY-11, BROWSER-01 (ยืนยันผ่าน keyboard จริงบน browser)
- จุดโค้ด: `openPaymentModal`, `updateCartQty`, `confirmPayment`, modal payment เป็น div และไม่มี focus trap
- ทำซ้ำ: เพิ่มเซ็ต90 + สินค้า40 → เปิดรับเงิน130 → Shift+Tab กลับไปปุ่ม + ของตะกร้าด้านหลัง → Enter เพิ่มสินค้า40
- ควรได้: ตะกร้าถูกล็อก หรือยอดรับเงินอัปเดตเป็น170และตรวจยอดใหม่ก่อนยืนยัน
- ที่ได้: ตะกร้า170 แต่หน้ารับเงิน130 และ confirmPayment บันทึก totalAmount130 ในขณะที่รายการมีมูลค่า170
- หลักฐาน: `results/payment-stale.jpg`, `results/browser.json`
- แนวแก้: snapshot และล็อกตะกร้าตลอดการรับเงิน ใช้ modal ที่จัดการ focus และคำนวณ/ตรวจ total จาก order items ตอนยืนยันอีกครั้ง

## DEF-06 — P1: แก้สินค้าเก่าทับสต็อกที่เพิ่งขายไป

- Test: INV-13
- จุดโค้ด: `openProductModal`, `saveProduct`
- ทำซ้ำ: เปิดแก้ A ขณะมี10ชิ้น → จำลองอีกเครื่องขายเหลือ8 → แก้ชื่ออย่างเดียวแล้วบันทึกฟอร์มเก่า
- ควรได้: ชื่อเปลี่ยนและสต็อกยัง8
- ที่ได้: `saveProduct` ส่ง stock10 จากฟอร์มไปทับฐานข้อมูล ยอดกลับเป็น10
- แนวแก้: update เฉพาะฟิลด์ที่เปลี่ยน; การแก้ยอดสต็อกใช้ transaction/version check หรือ stock adjustment แยก

## DEF-01 — P1 security risk: Login เป็น client-only gate

- Test: AUTH-08 (isolated client test; ไม่ได้เข้าถึงฐานข้อมูลจริงโดยไม่มีสิทธิ์)
- จุดโค้ด: `login.html` handleLogin, head redirect ใน `index.html`, `startCloudData`
- ทำซ้ำ: ตั้ง sessionStorage.isLoggedIn เป็น true โดยไม่ผ่าน handleLogin แล้วเริ่ม app
- ควรได้สำหรับระบบควบคุมสิทธิ์: ต้องมี identity ที่ยืนยันจาก backend ก่อนเปิดข้อมูล/เขียนขาย
- ที่ได้: app ใช้ค่าใน sessionStorage และเริ่มทั้ง5subscriptions ไม่มี Firebase Auth ใน flow นี้ Username ที่อนุญาตอยู่ใน source
- ข้อจำกัด: สรุปได้ว่า client gate ถูกข้าม ไม่ได้สรุปว่า Firestore Rules เปิดสาธารณะ เพราะไม่ตรวจ/โจมตี production Rules
- แนวแก้: Firebase Auth และ Rules ที่ผูกสิทธิ์ผู้ใช้จริง; แก้ client gate อย่างเดียวไม่พอ

## DEF-09 — P1: ลบบัญชีสุดท้ายแล้วยังรับโอนเข้าบัญชีที่ลบ

- Test: ACC-06
- จุดโค้ด: accounts snapshot ใน `startCloudData`, `deleteAccount`
- ทำซ้ำ: มีบัญชีเดียวชื่อDeleted → โหลดเป็นactive → ลบบัญชีนี้ → เปิดรับเงินใหม่
- ควรได้: ต้องเลือก/เพิ่มบัญชีใหม่ หรือปิดรับโอน
- ที่ได้: snapshot อัปเดต savedAccounts เป็น[] แต่ไม่เคลียร์ activeAccount ทำให้ชื่อและQRยังใช้Deleted
- แนวแก้: เคลียร์ activeAccount และปิด PromptPay ถ้าไม่มีบัญชีที่ใช้งานได้

## DEF-03 — P2: โหลดบัญชีล้มเหลวแต่ยังพร้อมรับโอนด้วย fallback

- Test: DATA-07
- จุดโค้ด: accounts subscription ไม่มี error handler; activeAccount เริ่มด้วยค่าคงที่
- ทำซ้ำ: inject unavailable/permission-denied ให้ accounts subscription → เปิดหน้ารับเงิน
- ควรได้ตาม safe-payment criterion: แจ้งว่าไม่ทราบบัญชีปัจจุบันและไม่ยืนยัน PromptPay จนตรวจบัญชีได้
- ที่ได้: ยืนยันได้ด้วยบัญชีค่าเริ่มต้นโดยไม่แจ้งว่าบัญชีจริงโหลดไม่สำเร็จ
- แนวแก้: แยก loading/ready/error ของ accounts และปิด flow โอนเมื่อ error; เงินสดยังใช้งานได้

## DEF-08 — P2: บันทึกเลขพร้อมเพย์ที่ไม่ใช่ตัวเลขได้

- Test: ACC-05
- จุดโค้ด: `addNewAccount`, `generatePromptPayPayload`
- ทำซ้ำ: ชื่อInvalid และ PromptPay `abcdefghij` → เพิ่มบัญชี
- ควรได้: ปฏิเสธรูปแบบที่ไม่รองรับ
- ที่ได้: ผ่านเพราะตรวจเพียงความยาว>=10 จากนั้นสร้าง payload ที่ไม่ใช่หมายเลขผู้รับที่ถูกต้อง
- แนวแก้: กำหนดชนิด PromptPay ที่รองรับและตรวจรูปแบบก่อนบันทึกและก่อนสร้างQR; ไม่ใช้เพียง length

## DEF-02 — P2: รายงานแสดงเหมือนไม่มีการขายเมื่อโหลดประวัติล้มเหลว

- Test: DATA-06
- จุดโค้ด: salesHistory subscription ใน `startCloudData`
- ทำซ้ำ: inject error ให้ประวัติการขาย → เปิดสรุปยอด
- ควรได้: สถานะโหลดล้มเหลวหรือข้อมูลไม่ครบ
- ที่ได้: ยอด0/ไม่มีประวัติ โดยไม่มีข้อความ error เพราะไม่มี error callback
- แนวแก้: แสดง loading/error แยกจาก empty-success state และมีทางโหลดใหม่

## DEF-05 — P2: Order ID ซ้ำได้

- Test: PAY-12
- จุดโค้ด: `confirmPayment`: `'ORD-' + Date.now().toString().slice(-6)`
- ทำซ้ำ: สองออเดอร์เมื่อ Date.now เท่ากัน ได้ display Order ID เดียวกัน
- ผลเพิ่มเติมจากสูตร: suffix หมุนซ้ำทุก1,000,000ms (16นาที40วินาที)
- ควรได้: identifier ไม่ซ้ำสำหรับอ้างอิงออเดอร์
- ที่ได้: Firestore document ID ยังแยกกัน แต่เลขอ้างอิงที่โชว์/ส่งออกซ้ำ ทำให้ตามรายการผิดได้
- แนวแก้: ใช้ UUID/Firestore document ID หรือ server-issued unique reference

## DEF-07 — P2: เปลี่ยนชื่อผู้ขายแต่ตัวกรองสต็อกยังใช้ชื่อเก่า

- Test: SELL-07
- จุดโค้ด: `renameSeller`
- ทำซ้ำ: กรองสต็อก Akane → เปลี่ยนชื่อผู้ขายเป็นRenamed
- ควรได้: inventoryPerson เปลี่ยนเป็นRenamed และยังเห็นรายการเดิม
- ที่ได้: อัปเดต currentPerson ของPOS แต่ inventoryPerson ยังคงAkane จึงกรองไม่เจอสินค้า
- แนวแก้: อัปเดตตัวกรอง inventoryPerson ด้วยเมื่อ rename สำเร็จ

## DEF-10 — P2: จำนวนชิ้นใน CSV ไม่ตรงรายงานเซ็ต

- Test: CSV-03
- จุดโค้ด: `exportToCSV`
- ทำซ้ำ: เซ็ต A2+B1 จำนวน3เซ็ต และ A เดี่ยว1 → ดูรายงานและ Export CSV
- ควรได้: physical quantity10ชิ้นทั้งสองที่ หรือแยกคอลัมน์จำนวนเซ็ต/หน่วยขายกับจำนวนสินค้าจริงอย่างชัดเจน
- ที่ได้: รายงาน10ชิ้น แต่ CSV Total Qty4 ซึ่งนับ3เซ็ต+1สินค้า และไม่มี breakdown ให้คำนวณจำนวนข้างใน
- แนวแก้: ส่งออก physical quantity จาก stockItems และคอลัมน์/ตารางส่วนประกอบเซ็ต

## DEF-11 — P3 export gap: โน้ตไม่ถูกส่งออกใน CSV

- Test: CSV-04 (เกณฑ์ความครบถ้วนที่เสนอสำหรับการส่งออก ไม่ได้ยืนยันว่ามี requirement เดิมให้ export โน้ต)
- จุดโค้ด: `exportToCSV`
- ทำซ้ำ: บันทึก orderNote แล้ว Export CSV
- ควรได้ถ้าต้องการ CSV เป็นสำเนารายงานครบ: มีคอลัมน์โน้ต
- ที่ได้: header และrowไม่มี orderNote ข้อมูลติดตามปัญหาหายจากไฟล์ส่งออก
- แนวแก้: เพิ่มคอลัมน์และ escape quotes/newlines ตามมาตรฐานCSV

## DEF-12 — P3 UX: สต็อกที่กรองไม่เจอไม่มีข้อความอธิบาย

- Test: INV-02
- จุดโค้ด: `renderInventoryTable`
- ทำซ้ำ: ตั้งตัวกรองที่ไม่มีสินค้า
- ควรได้: empty state เช่น ไม่พบสินค้า และทางล้างตัวกรอง
- ที่ได้: tbody ว่าง เห็นเพียงหัวตาราง (summaryยังนับ0ถูกต้อง)
- แนวแก้: empty row colspan7 พร้อมข้อความและล้างตัวกรอง

## สถานะ

ทุกประเด็นยังเปิดอยู่และมี failed test รองรับ ไม่ได้แก้ production code หรือกดขาย/ลบข้อมูลร้านจริง ตรวจรายละเอียดแต่ละเคสและผลล่าสุดที่ `TEST-CASES.md` และ `results/latest.json` การแก้ควรเริ่มจาก DEF-04/06/09 และยืนยันสิทธิ์ backend ของ DEF-01
