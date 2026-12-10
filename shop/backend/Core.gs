/* Shared, side-effect-free rules used by the browser and Apps Script. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.ShopCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const defaults={title:'Akanezz2314',subtitle:'รอบเก็บตกออนไลน์',enabled:false,
    opensAt:'2026-12-08T00:00:00+07:00',closesAt:'2026-12-16T00:00:00+07:00',
    preorderOpensAt:'2026-12-09T00:00:00+07:00',preorderClosesAt:'2026-12-13T00:00:00+07:00',
    shippingMessage:'เริ่มจัดส่งตั้งแต่วันที่ 20 ธันวาคม 2569 เป็นต้นไป โดยจัดส่งสินค้าทั้งหมดในออร์เดอร์พร้อมกัน',
    announcement:'เปิดรับออร์เดอร์รอบเก็บตกถึงวันที่ 15 ธันวาคม 2569 เวลา 23:59 น. / โดจินชิเคียงผกาเปิดพรี 9–12 ธันวาคมนี้ค่ะ',
    announcementEnabled:true,announcementSeconds:28,contact:'หากมีคำถามเพิ่มเติม หรือพบเจอปัญหา ติดต่อ Facebook: นุเนะ แมวเม่น | X : @Akanezz2314',
    shipping:{registered:3000,ems:5000,combined:0},holdMinutes:15,sourceEventId:'',products:{}};
  const fail=(code,message)=>{const e=new Error(message);e.code=code;throw e;};
  function moneyCents(value){const n=Number(value);if(!Number.isFinite(n)||n<0||n>1000000)fail('PRICE','ราคาสินค้าไม่ถูกต้อง');return Math.round(n*100);}
  function ms(value){const n=Date.parse(value);if(!Number.isFinite(n))fail('DATE','วันเปิด–ปิดไม่ถูกต้อง');return n;}
  function settings(input){const s=Object.assign({},defaults,input||{});s.shipping=Object.assign({},defaults.shipping,input?.shipping,{combined:0});s.products=input?.products||{};return s;}
  const shippingLabels={registered:'ไปรษณีย์ลงทะเบียน',ems:'EMS',combined:'ส่งพร้อมพรีออร์เดอร์ก่อนหน้า'};
  function shippingLabel(method){return Object.hasOwn(shippingLabels,method)?shippingLabels[method]:'ไม่ระบุวิธีจัดส่ง';}
  function shippingCost(config,method){const s=settings(config);if(typeof method!=='string'||!Object.hasOwn(shippingLabels,method)||!Number.isSafeInteger(s.shipping[method])||s.shipping[method]<0)fail('SHIPPING','กรุณาเลือกวิธีจัดส่ง');return s.shipping[method];}
  function windowState(opensAt,closesAt,now){return now<ms(opensAt)?'upcoming':now>=ms(closesAt)?'closed':'open';}
  function campaignState(config,now){const s=settings(config);return !s.enabled?'paused':windowState(s.opensAt,s.closesAt,now);}
  function productRule(product,config){const s=settings(config),r=s.products[product.docId]||{};const preorder=r.mode==='preorder';return {mode:preorder?'preorder':'stock',note:r.note||'',hidden:r.hidden===true,opensAt:r.opensAt|| (preorder?s.preorderOpensAt:s.opensAt),closesAt:r.closesAt||(preorder?s.preorderClosesAt:s.closesAt)};}
  function requirements(product,quantity,all){
    const map={};
    if(product.kind==='bundle'){
      if(!Array.isArray(product.components)||!product.components.length)fail('BUNDLE','ข้อมูลเซ็ตสินค้าไม่ครบ');
      for(const part of product.components){const p=all.find(x=>x.docId===part.docId);if(!p||p.kind==='bundle'||!Number.isSafeInteger(part.qty)||part.qty<1)fail('BUNDLE','สินค้าในเซ็ตไม่พร้อมขาย');map[p.docId]=(map[p.docId]||0)+part.qty*quantity;}
    }else map[product.docId]=quantity;
    return map;
  }
  function available(product,all){if(product.kind!=='bundle')return Math.max(0,Number(product.stock)||0);try{const req=requirements(product,1,all);return Math.max(0,Math.min(...Object.entries(req).map(([id,q])=>Math.floor((Number(all.find(p=>p.docId===id)?.stock)||0)/q))));}catch{return 0;}}
  function productState(product,all,config,now){const r=productRule(product,config);if(r.hidden)return 'hidden';const w=windowState(r.opensAt,r.closesAt,now);if(w!=='open')return w;return r.mode==='preorder'||available(product,all)>0?'open':'soldout';}
  function quote(lines,all,config,shipping,now){
    const s=settings(config);if(campaignState(s,now)!=='open')fail('CLOSED','รอบสั่งซื้อนี้ยังไม่เปิดหรือปิดรับแล้ว');
    if(!Array.isArray(lines)||!lines.length||lines.length>80)fail('CART','กรุณาเลือกสินค้า');
    const shippingCents=shippingCost(s,shipping);
    const seen=new Set(),stock={},items=[];let goodsCents=0,expiresAt=Math.min(now+s.holdMinutes*60000,ms(s.closesAt));
    for(const line of lines){
      if(!line||typeof line.docId!=='string'||seen.has(line.docId)||!Number.isSafeInteger(line.qty)||line.qty<1||line.qty>99)fail('CART','จำนวนสินค้าไม่ถูกต้อง');seen.add(line.docId);
      const p=all.find(p=>p.docId===line.docId);if(!p||productState(p,all,s,now)!=='open')fail('UNAVAILABLE','สินค้าบางรายการหมดหรือหมดเวลาสั่งแล้ว กรุณาตรวจตะกร้า');
      const r=productRule(p,s),priceCents=moneyCents(p.price);goodsCents+=priceCents*line.qty;expiresAt=Math.min(expiresAt,ms(r.closesAt));
      if(r.mode!=='preorder'){for(const [id,q] of Object.entries(requirements(p,line.qty,all)))stock[id]=(stock[id]||0)+q;}
      items.push({docId:p.docId,name:String(p.name),price:priceCents/100,qty:line.qty,category:p.category||'ทั่วไป',person:p.person||'',mode:r.mode,note:r.note,...(p.kind==='bundle'?{kind:'bundle',components:p.components.map(c=>({...c,name:all.find(x=>x.docId===c.docId)?.name||c.docId,person:all.find(x=>x.docId===c.docId)?.person||''}))}:{})});
    }
    for(const [id,q] of Object.entries(stock)){const remaining=Number(all.find(p=>p.docId===id)?.stock);if(!Number.isSafeInteger(remaining)||remaining<q)fail('STOCK','สินค้ามีไม่พอกับจำนวนที่เลือก กรุณาตรวจตะกร้าใหม่');}
    return {items,stock,shipping,goodsCents,shippingCents,totalCents:goodsCents+shippingCents,expiresAt};
  }
  function recipient(input){const r={};for(const [key,max] of Object.entries({name:150,contact:200,phone:30,address:1500,postal:5,note:1000})){r[key]=String(input?.[key]||'').trim();if(r[key].length>max)fail('RECIPIENT','ข้อมูลผู้รับยาวเกินกำหนด');}
    const email=String(input?.email||'').trim().toLowerCase();if(email){if(email.length>254||!/^([^\s@]+)@([^\s@]+)\.([^\s@]+)$/.test(email))fail('RECIPIENT','กรุณากรอกอีเมลให้ถูกต้อง');r.email=email;}
    if(!r.name||!r.contact||r.address.length<10||!/^0\d{8,9}$/.test(r.phone.replace(/[\s-]/g,''))||!/^\d{5}$/.test(r.postal))fail('RECIPIENT','กรุณากรอกชื่อ ช่องทางติดต่อ เบอร์โทร ที่อยู่ และรหัสไปรษณีย์ให้ครบ');return r;}
  function validateSettings(input){const s=settings(input);if(ms(s.opensAt)>=ms(s.closesAt)||ms(s.preorderOpensAt)>=ms(s.preorderClosesAt))fail('DATE','วันปิดต้องอยู่หลังวันเปิด');
    for(const key of ['title','subtitle','announcement','shippingMessage','contact'])if(typeof s[key]!=='string'||s[key].length>2000)fail('SETTINGS','ข้อความยาวเกินกำหนด');
    if(!Number.isSafeInteger(s.announcementSeconds)||s.announcementSeconds<10||s.announcementSeconds>120)fail('SETTINGS','ความเร็วประกาศต้องอยู่ระหว่าง 10–120 วินาที');
    if(!Number.isSafeInteger(s.holdMinutes)||s.holdMinutes<5||s.holdMinutes>30)fail('SETTINGS','เวลาจองต้องอยู่ระหว่าง 5–30 นาที');
    for(const n of Object.values(s.shipping))if(!Number.isSafeInteger(n)||n<0||n>100000)fail('SHIPPING','ค่าส่งไม่ถูกต้อง');
    for(const r of Object.values(s.products)){if(!['stock','preorder'].includes(r.mode)||typeof r.note!=='string'||r.note.length>1000)fail('SETTINGS','ข้อมูลหมายเหตุสินค้าไม่ถูกต้อง');if(r.opensAt)ms(r.opensAt);if(r.closesAt)ms(r.closesAt);if(r.opensAt&&r.closesAt&&ms(r.opensAt)>=ms(r.closesAt))fail('DATE','วันปิดสินค้าต้องอยู่หลังวันเปิด');}
    return s;
  }
  function sellers(items){const result={};for(const i of items){let names=i.kind==='bundle'?[...new Set((i.components||[]).map(c=>String(c.person||'ไม่ระบุ').trim()||'ไม่ระบุ'))].sort((a,b)=>a.localeCompare(b,'th')):[String(i.person||'ไม่ระบุ').trim()||'ไม่ระบุ'];if(!names.length)names=['ไม่ระบุ'];const cents=moneyCents(i.price)*i.qty,each=Math.floor(cents/names.length),extra=cents%names.length;names.forEach((name,index)=>result[name]=(result[name]||0)+each+(index<extra?1:0));}return result;}
  function formatField(id,value){return id+String(value.length).padStart(2,'0')+value;}
  function crc16(payload){let crc=65535;for(let i=0;i<payload.length;i++){crc^=payload.charCodeAt(i)<<8;for(let j=0;j<8;j++)crc=(crc&32768)?((crc<<1)^4129)&65535:(crc<<1)&65535;}return crc.toString(16).toUpperCase().padStart(4,'0');}
  // SCB mini-QR specification: https://developer.scb/assets/documents/documentation/qr-payment/extracting-data-from-mini-qr.pdf
  // Structure/CRC checks do not verify a transfer, the amount, or receipt of money.
  function parseBankSlipQr(raw){
    const invalid=()=>fail('SLIP_QR','QR นี้ไม่ใช่ QR สลิปโอนเงินธนาคารไทยที่อ่านได้ครบถ้วน กรุณาแนบสลิปจากแอปธนาคารอีกครั้ง');
    if(typeof raw!=='string'||!raw.length||raw.length>10300||!/^[\x20-\x7E]+$/.test(raw))invalid();
    function tlv(text){
      const fields=new Map();let offset=0;
      while(offset<text.length){
        const header=text.slice(offset,offset+4);if(!/^\d{4}$/.test(header))invalid();
        const tag=header.slice(0,2),length=Number(header.slice(2)),start=offset+4,end=start+length;
        if(end>text.length||fields.has(tag))invalid();fields.set(tag,{value:text.slice(start,end),start});offset=end;
      }
      return fields;
    }
    const outer=tlv(raw),tags=[...outer.keys()];
    if(tags[0]!=='00'||tags[tags.length-1]!=='91'||outer.has('63')||outer.get('51')?.value!=='TH')invalid();
    const root=outer.get('00').value;if(!root.length||root.length>99)invalid();const nested=tlv(root);
    const sendingBank=nested.get('01')?.value,transRef=nested.get('02')?.value,checksum=outer.get('91');
    if(nested.get('00')?.value!=='000001'||!/^\d{3}$/.test(sendingBank||'')||sendingBank==='000'||!transRef||transRef.length>25||!/^[a-fA-F0-9]{1,4}$/.test(checksum.value))invalid();
    if(parseInt(checksum.value,16)!==parseInt(crc16(raw.slice(0,checksum.start)),16))invalid();
    return {sendingBank,transRef};
  }
  function promptpay(phone,cents,reference){const n=String(phone).replace(/[^0-9]/g,'');if(!/^0\d{9}$/.test(n)||!Number.isSafeInteger(cents)||cents<=0)fail('ACCOUNT','บัญชีรับเงินไม่พร้อม');
    let p=formatField('00','01')+formatField('01','12')+formatField('29',formatField('00','A000000677010111')+formatField('01','0066'+n.substring(1)))+formatField('58','TH')+formatField('53','764')+formatField('54',(cents/100).toFixed(2));const ref=String(reference||'').replace(/[^A-Z0-9]/g,'').slice(0,20);if(ref)p+=formatField('62',formatField('05',ref));p+='6304';return p+crc16(p);}
  return {defaults,settings,shippingLabel,shippingCost,validateSettings,campaignState,productRule,productState,requirements,available,quote,recipient,sellers,moneyCents,promptpay,crc16,parseBankSlipQr,fail};
});
