# Test cases — Akane POS

Source SHA-256: `99eb205e074eb685e3f65d8791ca1cd387ba1c3e2c94d9e10567aace28fac443`

| ID | Area | Test case / expected behavior | Result | Defect |
|---|---|---|---|---|
| AUTH-01 | Login | ยอมรับผู้ใช้ที่อนุญาต akanezz2314 | PASS |  |
| AUTH-02 | Login | ยอมรับผู้ใช้ที่อนุญาต Notton | PASS |  |
| AUTH-03 | Login | ยอมรับผู้ใช้ที่อนุญาต  AKANEZZ2314  | PASS |  |
| AUTH-04 | Login | ปฏิเสธ Username "" | PASS |  |
| AUTH-05 | Login | ปฏิเสธ Username "unknown" | PASS |  |
| AUTH-06 | Login | ผู้ใช้ที่ล็อกอินแล้วถูกส่งไป index | PASS |  |
| AUTH-07 | Login | ออกจากระบบล้างสถานะ session | PASS |  |
| LOGIN-FX-01 | Login animation | ภาพตกสลับไฟล์1.pngและ2.png | PASS |  |
| LOGIN-FX-02 | Login animation | physics เคลื่อนวัตถุและไม่เกิด NaN | PASS |  |
| LOGIN-FX-03 | Login animation | วัตถุหมดอายุถูกนำออกไม่สะสมในDOM | PASS |  |
| NAV-01 | Navigation | สลับ POS/สต็อก/รายงานและตะกร้าถูกต้อง | PASS |  |
| DATA-01 | Cloud | เริ่ม subscribe เพียงครั้งเดียว | PASS |  |
| DATA-02 | Cloud | อัปเดตสินค้าจาก snapshot และคำนวณจำนวนเซ็ต | PASS |  |
| DATA-03 | Cloud | snapshot ประวัติเรียงล่าสุดก่อน | PASS |  |
| DATA-04 | Cloud | โหลดสินค้าไม่สำเร็จแสดงปุ่มลองใหม่ | PASS |  |
| DATA-05 | Cloud | โหลดสีหมวดหมู่ล้มเหลวมีข้อความ | PASS |  |
| DATA-06 | Cloud | โหลดประวัติไม่สำเร็จต้องแจ้งว่ารายงานไม่ครบ | PASS |  |
| DATA-07 | Cloud | โหลดบัญชีล้มเหลวต้องปิดการรับเงินโอน | PASS |  |
| POS-01 | Storefront | เซ็ตโปรโมชั่นมาก่อน ALL และไม่มีปุ่มซ้ำ | PASS |  |
| POS-02 | Storefront | เลือกประเภทแล้วแสดงเฉพาะสินค้าในประเภท | PASS |  |
| POS-03 | Storefront | กรองผู้ขายร่วมกับประเภท | PASS |  |
| POS-04 | Storefront | ค้นหาไม่แยกตัวพิมพ์เล็กใหญ่ | PASS |  |
| POS-05 | Storefront | ค้นหาหน่วง 150ms หลังพิมพ์สุดท้าย | PASS |  |
| POS-06 | Storefront | ชื่อสินค้ามี HTML แสดงเป็นข้อความ | PASS |  |
| CART-01 | Cart | เพิ่มสินค้าเดี่ยวและรวมราคา | PASS |  |
| CART-02 | Cart | สินค้าสต็อกศูนย์เพิ่มไม่ได้ | PASS |  |
| CART-03 | Cart | เพิ่มเกินสต็อกถูกปฏิเสธ | PASS |  |
| CART-04 | Cart | ลดเหลือศูนย์ลบรายการ | PASS |  |
| CART-05 | Cart | ล้างตะกร้า | PASS |  |
| CART-06 | Cart | เซ็ตกับสินค้าเดี่ยวใช้สต็อกร่วมกัน | PASS |  |
| CART-07 | Cart | ล็อกตะกร้าขณะชำระเงิน | PASS |  |
| CART-08 | Cart | ปฏิเสธจำนวนทศนิยม | PASS |  |
| PAY-01 | Checkout | ไม่เปิดรับเงินเมื่อตะกร้าว่าง | PASS |  |
| PAY-02 | Checkout | เงินสดไม่ครบยอดยืนยันไม่ได้ | PASS |  |
| PAY-03 | Checkout | เงินสดพอดีตัดสต็อกและบันทึกเงินทอนศูนย์ | PASS |  |
| PAY-04 | Checkout | เงินทอนทศนิยมคิดเป็นสตางค์ | PASS |  |
| PAY-05 | Checkout | รับเงินโอนบันทึกบัญชีและจำนวนสินค้า | PASS |  |
| PAY-06 | Checkout | ขายเซ็ตและสินค้าเดี่ยวรวมรายการตัดสต็อกครั้งเดียว | PASS |  |
| PAY-07 | Checkout | สต็อกเปลี่ยนก่อนยืนยันไม่เขียนออเดอร์บางส่วน | PASS |  |
| PAY-08 | Checkout | สินค้าในตะกร้าถูกลบก่อนยืนยันไม่บันทึก | PASS |  |
| PAY-09 | Checkout | Firestore ปฏิเสธเขียนต้องคืนสถานะและเก็บตะกร้า | PASS |  |
| PAY-10 | Checkout | กดยืนยันพร้อมกันสองครั้งสร้างออเดอร์เดียว | PASS |  |
| PAY-11 | Checkout | ไม่คิดเงินจากยอดเก่าหลังแก้ตะกร้าในหน้ารับเงิน | PASS |  |
| PAY-12 | Checkout | Order ID ไม่ซ้ำเมื่อขายภายในมิลลิวินาทีเดียว | PASS |  |
| PAY-13 | Checkout | ล้างอักขระและทศนิยมเกินสองตำแหน่งจากยอดเงินสด | PASS |  |
| PAY-14 | Checkout | สต็อกไม่ใช่จำนวนเต็มไม่อนุญาตขาย | PASS |  |
| QR-01 | PromptPay | CRC16 ตรง known vector 123456789 | PASS |  |
| QR-02 | PromptPay | Payload มีเบอร์ไทยและยอดเงินสองทศนิยม | PASS |  |
| QR-03 | PromptPay | QR อ้างอิงใหม่แต่ยอดเงินเดิม | PASS |  |
| QR-04 | PromptPay | reference ล้างอักขระและจำกัดความยาว | PASS |  |
| INV-01 | Inventory | กรองผู้ขายและประเภทและนับจำนวนรายการ | PASS |  |
| INV-02 | Inventory | ตัวกรองไม่มีผลลัพธ์มี empty state | PASS |  |
| INV-03 | Inventory | สร้างสินค้าเดี่ยวพร้อมราคาและสต็อก | PASS |  |
| INV-04 | Inventory | ปฏิเสธข้อมูลสินค้า {"input-prod-name":""} | PASS |  |
| INV-05 | Inventory | ปฏิเสธข้อมูลสินค้า {"input-prod-price":-1} | PASS |  |
| INV-06 | Inventory | ปฏิเสธข้อมูลสินค้า {"input-prod-stock":-1} | PASS |  |
| INV-07 | Inventory | ปฏิเสธข้อมูลสินค้า {"input-prod-stock":1.5} | PASS |  |
| INV-08 | Inventory | แก้ราคา/ชื่อโดยไม่เปลี่ยนรูปเดิม | PASS |  |
| INV-09 | Inventory | ยกเลิกเพิ่มสินค้าไม่เขียนข้อมูล | PASS |  |
| INV-10 | Inventory | ลบสินค้าตามยืนยัน | PASS |  |
| INV-11 | Inventory | ไม่ลบสินค้าเมื่อยกเลิกยืนยัน | PASS |  |
| INV-12 | Inventory | ข้อผิดพลาดบันทึกสินค้าแสดงข้อความและปลดล็อก | PASS |  |
| INV-13 | Inventory | แก้สินค้าค้างไว้ต้องไม่ทับสต็อกที่ถูกขายไปแล้ว | PASS |  |
| SORT-01 | Ordering | สินค้าใหม่อยู่ก่อนสินค้าที่ไม่มี createdAt | PASS |  |
| SORT-02 | Ordering | ย้ายจากท้ายมาแรกเขียน rank ถูกต้อง | PASS |  |
| SORT-03 | Ordering | rank ซ้ำกลางรายการใช้ atomic batch | PASS |  |
| SORT-04 | Ordering | ย้ายตัวเองหรือ ID ไม่พบไม่เขียน | PASS |  |
| SORT-05 | Ordering | เขียนลำดับล้มเหลวแสดงข้อความ | PASS |  |
| SORT-06 | Ordering | ลูกศรคีย์บอร์ดย้ายลำดับ | PASS |  |
| SORT-07 | Ordering | drag and drop ส่ง target ถูกต้อง | PASS |  |
| SORT-08 | Ordering | touch drag จัดลำดับได้ | PASS |  |
| CAT-01 | Categories | เลือกหมวดหมู่เดิมแบบไม่แยกตัวพิมพ์ | PASS |  |
| CAT-02 | Categories | เพิ่มหมวดหมู่ใหม่และค้นหาได้ | PASS |  |
| CAT-03 | Categories | คีย์บอร์ด Enter เพิ่มประเภทใหม่ Escape ปิด | PASS |  |
| CAT-04 | Categories | บันทึกสีแล้ว tag ทุกจุดใช้สีเดียวกัน | PASS |  |
| CAT-05 | Categories | สีพื้นสว่างใช้ตัวอักษรเข้ม | PASS |  |
| CAT-06 | Categories | สีผิดรูปแบบ fallback ปลอดภัย | PASS |  |
| CAT-07 | Categories | บันทึกสีล้มเหลวแจ้งและเปิดปุ่มคืน | PASS |  |
| SELL-01 | Sellers | เลือกผู้ขาย canonical และเพิ่มคนใหม่ | PASS |  |
| SELL-02 | Sellers | assign ผู้ขายให้สินค้า | PASS |  |
| SELL-03 | Sellers | สีผู้ขายเข้มใช้สีตัวอักษรขาว | PASS |  |
| SELL-04 | Sellers | เปลี่ยนชื่อผู้ขายทุกสินค้าเป็น batch | PASS |  |
| SELL-05 | Sellers | ปฏิเสธชื่อซ้ำและชื่อว่าง | PASS |  |
| SELL-06 | Sellers | rename ล้มเหลวไม่อัปเดตบางสินค้า | PASS |  |
| SELL-07 | Sellers | rename ขณะกรองสต็อกย้ายตัวกรองตามชื่อใหม่ | PASS |  |
| SELL-08 | Sellers | เปิด bubble ผู้ขายและค้นหาตัวเลือก | PASS |  |
| IMG-01 | Images | zoom จำกัด 25%-250% | PASS |  |
| IMG-02 | Images | zoom out ใช้ contain และ focus ถูก clamp | PASS |  |
| IMG-03 | Images | ลูกศรปรับ crop ได้ทั้งสองแกน | PASS |  |
| IMG-04 | Images | pointer drag ปรับ crop สองแกนและ cancel | PASS |  |
| IMG-05 | Images | compress image คุมขนาด payload | PASS |  |
| IMG-06 | Images | ไฟล์อ่านไม่ได้แจ้ง error | PASS |  |
| IMG-07 | Images | รูปใหญ่เกินแม้ย่อแล้วถูกปฏิเสธ | PASS |  |
| IMG-08 | Images | อัปโหลดสินค้าและบันทึก focus | PASS |  |
| BND-01 | Bundles | เซ็ตใหม่ยังไม่เลือกสินค้า ไม่แสดงเลขศูนย์ทุกสินค้า | PASS |  |
| BND-02 | Bundles | เพิ่มรายการเริ่มหนึ่งและไม่เลือกซ้ำ/ไม่เลือกเซ็ตซ้อน | PASS |  |
| BND-03 | Bundles | เพิ่มลดจำนวนจำกัด 1 ถึง 9999 | PASS |  |
| BND-04 | Bundles | นำสินค้าออกจากเซ็ต | PASS |  |
| BND-05 | Bundles | เซ็ตว่างบันทึกไม่ได้ | PASS |  |
| BND-06 | Bundles | บันทึกสูตรเฉพาะสินค้าที่เลือก | PASS |  |
| BND-07 | Bundles | แก้เซ็ตโหลดสูตรเดิม | PASS |  |
| BND-08 | Bundles | สูตรอ้างอิงสินค้าที่ถูกลบต้องไม่หายเงียบ | PASS |  |
| BND-09 | Bundles | คำนวณจำนวนเซ็ตจากส่วนประกอบที่น้อยสุด | PASS |  |
| BND-10 | Bundles | รวมส่วนประกอบซ้ำและปฏิเสธจำนวนผิด | PASS |  |
| BND-11 | Bundles | บันทึกผิดพลาดไม่ปิดฟอร์มและปลดปุ่ม | PASS |  |
| BND-12 | Bundles | อัปโหลด cover บันทึกและลบรูปปกได้ | PASS |  |
| BND-13 | Bundles | cover ไฟล์ไม่ใช่รูปแจ้ง error และเก็บรูปเดิม | PASS |  |
| BND-14 | Bundles | ไม่เปลี่ยนรูปเมื่อแก้ชื่อเซ็ตอย่างเดียว | PASS |  |
| ACC-01 | Accounts | เพิ่มบัญชีใหม่และบัญชีแรกเป็น default | PASS |  |
| ACC-02 | Accounts | ปฏิเสธชื่อบัญชีว่างและเบอร์สั้น | PASS |  |
| ACC-03 | Accounts | เปลี่ยนบัญชีหลักอัปเดต QR | PASS |  |
| ACC-04 | Accounts | เปิดปิดการจัดการบัญชีและลบบัญชี | PASS |  |
| ACC-05 | Accounts | ปฏิเสธเบอร์ PromptPay ที่ไม่ใช่ตัวเลข | PASS |  |
| ACC-06 | Accounts | ลบบัญชีสุดท้ายต้องไม่ใช้บัญชีเดิมรับโอน | PASS |  |
| RPT-01 | Reports | ยอดรวมรายได้ ออเดอร์ และจำนวนชิ้นจริง | PASS |  |
| RPT-02 | Reports | รายละเอียดเซ็ตแสดง 3 เซ็ต A6 B3 รวม9 | PASS |  |
| RPT-03 | Reports | สูตรเซ็ตปัจจุบันเปลี่ยนไม่กระทบประวัติ | PASS |  |
| RPT-04 | Reports | กราฟชิ้นขายดีรวมจาก stockItems ไม่ใช่จำนวนเซ็ต | PASS |  |
| RPT-05 | Reports | ยอดขายประเภทไม่รวมราคาเซ็ตซ้ำกับส่วนประกอบ | PASS |  |
| RPT-06 | Reports | ประวัติรุ่นเก่าไม่มี stockItems ยังนับถูก | PASS |  |
| RPT-07 | Reports | ไม่มีประวัติมี empty state | PASS |  |
| NOTE-01 | Order notes | บันทึกโน้ตและเว้นบรรทัด | PASS |  |
| NOTE-02 | Order notes | ยกเลิกโน้ตไม่เขียนข้อมูล | PASS |  |
| NOTE-03 | Order notes | บันทึกล้มเหลวแสดง error และเก็บ dialog | PASS |  |
| NOTE-04 | Order notes | โน้ตที่เป็น HTML ถูก escape | PASS |  |
| CSV-01 | Export | ไม่มีข้อมูลไม่ดาวน์โหลด CSV | PASS |  |
| CSV-02 | Export | CSV escape quotes และขึ้นบรรทัดใหม่ | PASS |  |
| CSV-03 | Export | CSV จำนวนชิ้นตรงกับรายงานเมื่อขายเซ็ต | PASS |  |
| CSV-04 | Export | CSV มีโน้ตที่บันทึกในออเดอร์ | PASS |  |
| DEL-01 | Restore stock | ลบออเดอร์เซ็ตคืนจำนวนจริง | PASS |  |
| DEL-02 | Restore stock | ลบซ้ำไม่คืนสต็อกซ้ำ | PASS |  |
| DEL-03 | Restore stock | ลบพร้อมกันคืนครั้งเดียว | PASS |  |
| DEL-04 | Restore stock | สินค้าที่ถูกลบคืนไม่ได้แต่ห้ามคืนบางส่วน | PASS |  |
| DEL-05 | Restore stock | คืนสต็อกไม่สำเร็จห้ามลบออเดอร์ | PASS |  |
| DEL-06 | Restore stock | ยกเลิกยืนยันลบไม่เปลี่ยนข้อมูล | PASS |  |
| DEL-07 | Restore stock | ล้างประวัติอย่างเดียวไม่คืนสต็อก | PASS |  |
| DEL-08 | Restore stock | ออเดอร์เก่า items ซ้ำต้องรวมจำนวนก่อนคืน | PASS |  |
| CON-01 | Concurrency | สองเครื่องแย่งสต็อกสินค้าเดียวกันต้องไม่ขายเกิน | PASS |  |
| CON-02 | Concurrency | สองเครื่องลบออเดอร์เดียวกันคืนครั้งเดียว | PASS |  |
| STAB-01 | Stability | สลับแท็บซ้ำ100รอบไม่เพิ่ม subscription หรือเกิด error | PASS |  |
| STAB-02 | Stability | render สินค้า500รายการและค้นหาถูกต้อง | PASS |  |
| STAB-03 | Stability | render รายงานออเดอร์1000รายการคำนวณยอดไม่คลาดเคลื่อน | PASS |  |
| FIX-01 | Checkout regression | เปิดชำระเงินแล้วล็อกเพิ่ม/ลด/ล้างตะกร้า | PASS |  |
| FIX-02 | Checkout regression | ปฏิเสธตะกร้าที่ถูกเปลี่ยนก่อน confirm แม้ข้ามUIlock | PASS |  |
| FIX-03 | Checkout regression | QR และเงินสดใช้ยอดเป็นสตางค์เดียวกัน | PASS |  |
| FIX-04 | Stock regression | เปลี่ยนสต็อกโดยตั้งใจเมื่อไม่มี conflict | PASS |  |
| FIX-05 | Stock regression | แจ้ง stock conflict และไม่เขียน metadata บางส่วน | PASS |  |
| FIX-06 | Accounts regression | เปลี่ยนบัญชีล้มเหลวคงผู้รับและ default เดิมแบบatomic | PASS |  |
| FIX-07 | Accounts regression | บัญชีโหลดerrorยังขายเงินสดได้แต่ไม่สร้างQRใหม่ | PASS |  |
| FIX-08 | Accounts regression | บัญชีที่เคยถูกลบสร้างQRเก่าไม่ได้ | PASS |  |
| FIX-09 | Accounts regression | เลือกบัญชีใหม่ระหว่างกำลังรับเงินไม่ได้ | PASS |  |
| FIX-10 | Reports regression | โหลดประวัติสำเร็จหลังerrorล้างข้อความ error | PASS |  |
| FIX-11 | Export regression | CSV มีส่วนประกอบเซ็ตและหน่วยขายแยกจากจำนวนชิ้น | PASS |  |
| FIX-12 | Inventory regression | ปุ่มล้างตัวกรองกลับมาเห็นสินค้าทั้งหมด | PASS |  |
| QR-SAFE-01 | QR compatibility | ฟังก์ชัน QR ทั้ง5และURLไลบรารีตรงกับเวอร์ชันเดิมทุกอักขระ | PASS |  |
| QR-SAFE-02 | QR compatibility | payload ตรง baseline สำหรับ9ยอดเงินและ3ผู้รับ | PASS |  |
| QR-SAFE-03 | QR compatibility | ผู้รับ ยอดเงิน และ THB ถูกต้องโดยparserอิสระ | PASS |  |
| QR-SAFE-04 | QR compatibility | QR payload checksumตรวจอิสระและการrefreshไม่เปลี่ยนยอดหรือผู้รับ | PASS |  |
| QR-SAFE-05 | QR compatibility | QR library โหลดไม่ได้ต้องไม่เปิดยืนยันโอนแต่เงินสดยังขายได้ | PASS |  |
| QR-SAFE-06 | QR compatibility | QR renderer error ล้างภาพและปิดยืนยันโอน | PASS |  |
| QR-SAFE-07 | QR compatibility | เปิดหน้ารับเงินใหม่ต้องสร้างQRสำหรับยอดใหม่หลังปิดแก้ตะกร้า | PASS |  |
| SELLER-01 | Seller revenue | สินค้าเดี่ยวอิงเจ้าของสินค้าปัจจุบันตามช่องผู้ขาย | PASS |  |
| SELLER-02 | Seller revenue | ตะกร้าผสมแบ่งเซ็ตครึ่งและรวมสินค้าเดี่ยวรายคน | PASS |  |
| SELLER-03 | Seller revenue | เซ็ตเจ้าของเดียวได้เต็มยอดแม้มีหลายสินค้า | PASS |  |
| SELLER-04 | Seller revenue | เซ็ต3เจ้าของแบ่งเท่ากันไม่ถ่วงจำนวนและรวมสตางค์ครบ | PASS |  |
| SELLER-05 | Seller revenue | หาผู้ขายบางชิ้นในเซ็ตไม่ได้เก็บส่วนแบ่งในแถวไม่ระบุ | PASS |  |
| SELLER-06 | Seller revenue | สินค้าที่ถูกลบยังใช้ผู้ขายที่มีบันทึกในออร์เดอร์ได้ | PASS |  |
| SELLER-07 | Seller revenue | สินค้าเดี่ยวที่ไม่มีเจ้าของไม่ทำยอดหาย | PASS |  |
| SELLER-08 | Seller revenue | เซ็ตเดิมไม่มีpersonในcomponentsอ่านเจ้าของจากสต็อกได้ | PASS |  |
| SELLER-09 | Seller revenue | ยึดยอดออร์เดอร์จริงแม้ต่างจากราคารายการและแจ้งหมายเหตุ | PASS |  |
| SELLER-10 | Seller revenue | ออร์เดอร์ไม่มีรายการเก็บยอดไว้ในแถวไม่ระบุ | PASS |  |
| SELLER-11 | Seller revenue | เปิดรายงานและรายละเอียดไม่เขียนฐานข้อมูลหรือแก้ออร์เดอร์สต็อก | PASS |  |
| SELLER-12 | Seller revenue | ลบออร์เดอร์แล้วส่วนแบ่งหายจากรายงานและคืนสต็อกตามเดิม | PASS |  |
| SELLER-13 | Seller revenue | ราคาสินค้าปัจจุบันไม่เปลี่ยนยอดของออร์เดอร์เก่า | PASS |  |
| SELLER-14 | Seller revenue | เปลี่ยนเจ้าของสินค้าแล้วรายงานย้ายส่วนแบ่งโดยไม่แก้ออร์เดอร์ | PASS |  |
| SELLER-15 | Seller revenue | ไม่ใช้สูตรเซ็ตปัจจุบันแทนรายการที่ขายจริง | PASS |  |
| SELLER-16 | Seller revenue | รองรับชื่อมีอักขระHTMLโดยไม่สร้างแท็กในรายงาน | PASS |  |
| SELLER-17 | Seller revenue | สะสมยอดหลายออร์เดอร์แล้วรวมตรงทุกรายการระดับสตางค์ | PASS |  |
| SELLER-18 | Seller revenue | ยังไม่มีออร์เดอร์แสดงempty stateและผลรวมศูนย์ | PASS |  |
| VIEW-01 | Viewport | resize ใช้ความสูง visualViewport เมื่อมี | PASS |  |
| VIEW-02 | Viewport | resize fallback window.innerHeight | PASS |  |
