const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),C=require('../core.js'),{harness}=require('./fixture.cjs');
test('combined shipping is always zero for legacy and overridden settings, retaining paid methods',()=>{
 const settings={enabled:true,shipping:{registered:3000,ems:5000,combined:9999}},now=Date.parse('2026-12-10T12:00:00+07:00'),products=[{docId:'a',name:'A',price:10.05,stock:5,person:'Akane'}];
 for(const input of [settings,{...settings,shipping:{registered:3000,ems:5000}},{...settings,shipping:{...settings.shipping,combined:-5}}]){
  const q=C.quote([{docId:'a',qty:3}],products,input,'combined',now);assert.equal(q.shippingCents,0);assert.equal(q.totalCents,3015);assert.deepEqual(q.stock,{a:3});assert.deepEqual(C.sellers(q.items),{Akane:3015});
 }
 assert.equal(C.shippingCost(settings,'registered'),3000);assert.equal(C.shippingCost(settings,'ems'),5000);assert.equal(C.shippingLabel('combined'),'ส่งพร้อมพรีออร์เดอร์ก่อนหน้า');for(const m of ['free','__proto__','constructor',null,{},'toString'])assert.throws(()=>C.shippingCost(settings,m));
 assert.equal(fs.readFileSync(path.join(__dirname,'../core.js'),'utf8'),fs.readFileSync(path.join(__dirname,'../backend/Core.gs'),'utf8'));
});
test('server reserves goods-only total, ignores supplied shipping amount and preserves zero-fee hold retries',()=>{
 const h=harness();h.config({...h.settings,shipping:{registered:3000,ems:5000,combined:12345}});
 const input={...h.keys(1),lines:[{docId:'a',qty:1}],shipping:'combined',shippingCents:99999,totalCents:1};const first=h.call('reserve',input);assert.equal(first.ok,true);assert.equal(first.data.shippingCents,0);assert.equal(first.data.totalCents,1500);assert.ok(first.data.qrPayload.includes('540515.00'));assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);
 const retry=h.call('reserve',{...input,shipping:'ems'});assert.equal(retry.data.shipping,'combined');assert.equal(retry.data.shippingCents,0);assert.equal(retry.data.totalCents,1500);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);
});
test('submitted combined-shipping orders, emails, tracking and seller totals keep zero shipping and correct label',()=>{
 const h=harness();assert.equal(h.reserve(1,[{docId:'a',qty:1},{docId:'pre',qty:1}],'combined').ok,true);assert.equal(h.submit(1).ok,true);const o=h.ctx.orders_()[0];assert.equal(o.shipping,'combined');assert.equal(o.shippingCents,0);assert.equal(o.totalCents,o.goodsCents);assert.equal(h.sent.length,2);for(const mail of h.sent){assert.match(mail.body,/ส่งพร้อมพรีออร์เดอร์ก่อนหน้า/);assert.equal(mail.body.includes('ค่าจัดส่ง (ลงทะเบียน)'),false);}
 const tracking=h.call('trackOrder',{orderNumber:o.orderNumber});assert.equal(tracking.ok,true);assert.equal(tracking.data.shipping,'combined');assert.equal(tracking.data.shippingCents,0);
 const token=h.admin();assert.equal(h.call('adminStatus',{token,id:o.id,status:'paid'}).ok,true);const sale=h.docs.get('onlineInventories/test/salesHistory/ONLINE-'+o.id);assert.equal(sale.shippingAmount,0);assert.equal(sale.totalAmount,275);assert.deepEqual(C.sellers(o.items),{Akane:1500,Notton:26000});
});
test('combined-shipping cancellation and restoration preserve total and adjust shared stock exactly once',()=>{
 const h=harness();h.ctx.shareOnlineStock_();const token=h.admin(),id=h.keys(1).id;assert.equal(h.reserve(1,[{docId:'a',qty:1}],'combined').ok,true);assert.equal(h.submit(1).ok,true);h.call('adminStatus',{token,id,status:'paid'});assert.equal(h.docs.get('posEvents/event/products/a').stock,1);
 const cancel={token,id,status:'cancelled',reason:'fixture'};assert.equal(h.call('adminStatus',cancel).ok,true);assert.equal(h.call('adminStatus',cancel).ok,true);assert.equal(h.docs.get('posEvents/event/products/a').stock,2);assert.equal(h.call('adminRestoreOrder',{token,id}).ok,true);assert.equal(h.call('adminRestoreOrder',{token,id}).ok,true);assert.equal(h.docs.get('posEvents/event/products/a').stock,1);const o=h.ctx.orders_()[0];assert.equal(o.totalCents,1500);assert.equal(o.shippingCents,0);assert.equal(h.docs.get('onlineInventories/test/salesHistory/ONLINE-'+id).shippingAmount,0);
});
