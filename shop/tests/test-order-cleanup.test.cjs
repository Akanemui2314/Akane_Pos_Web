const test=require('node:test'),assert=require('node:assert/strict'),{harness}=require('./fixture.cjs');
function setup({lines=[{docId:'a',qty:1}],status='pending'}={}){
 const h=harness(),token=h.admin();assert.equal(h.reserve(1,lines).ok,true);assert.equal(h.submit(1).ok,true);const id=h.keys(1).id;
 for(const next of ['paid','packed','shipped']){if(status==='pending')break;assert.equal(h.call('adminStatus',{token,id,status:next,tracking:'TEST123TH'}).ok,true);if(next===status)break;}
 return {h,token,id,mark:isTest=>h.call('adminTestOrder',{token,id,isTest}),clear:extra=>h.call('adminClearTestOrder',{token,id,...extra})};
}
function snapshot(h){return JSON.stringify([...h.docs].sort(([a],[b])=>a.localeCompare(b)));}
test('mark and unmark are explicit booleans, audited, idempotent, and never alter stock, items or money',()=>{
 const {h,id,token,mark}=setup(),before=h.ctx.orders_()[0],docs=snapshot(h),sent=h.sent.length,files=h.files.size;
 for(const value of ['true',1,null,undefined])assert.equal(mark(value).ok,false);
 assert.equal(mark(true).data.order.isTest,true);assert.equal(mark(true).ok,true);let o=h.ctx.orders_()[0];assert.equal(o.audit.length,1);assert.equal(o.audit[0].action,'testOrder');assert.equal(o.audit[0].previousIsTest,false);assert.equal(o.audit[0].isTest,true);
 assert.equal(mark(false).data.order.isTest,false);o=h.ctx.orders_()[0];assert.equal(o.audit.length,2);assert.equal(o.audit[1].previousIsTest,true);assert.equal(o.audit[1].isTest,false);for(const key of ['recipient','items','goodsCents','shippingCents','totalCents','status','slipFileId'])assert.deepEqual(o[key],before[key]);
 assert.equal(snapshot(h),docs);assert.equal(h.sent.length,sent);assert.equal(h.files.size,files);assert.equal(h.call('adminList',{token}).data.orders.find(o=>o.id===id).isTest,false);
});
test('cleanup refuses ordinary order even if request supplies isTest and never touches another order',()=>{
 const {h,id,token,clear}=setup();h.reserve(2,[{docId:'b',qty:1}]);h.submit(2);const beforeOrders=JSON.stringify(h.ctx.orders_()),docs=snapshot(h);
 assert.equal(clear({isTest:true}).ok,false);assert.equal(h.call('adminClearTestOrder',{token,id:h.keys(2).id,isTest:true}).ok,false);assert.equal(JSON.stringify(h.ctx.orders_()),beforeOrders);assert.equal(snapshot(h),docs);
});
test('cleanup pending test order restores once, archives without deleting history or slip, sends no email',()=>{
 const {h,id,mark,clear}=setup();mark(true);const sent=h.sent.length,files=h.files.size,slipId=h.ctx.orders_()[0].slipFileId;const first=clear();assert.equal(first.ok,true);assert.equal(first.data.cleared,true);assert.equal(first.data.order.isTest,true);assert.equal(first.data.order.status,'cancelled');assert.ok(first.data.order.archivedAt);assert.equal(first.data.order.cancellation.reason,'ล้างออร์เดอร์ทดสอบ');
 assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.equal(h.docs.get('posEvents/event/products/a').stock,2);assert.equal(h.ctx.orders_().length,1);assert.equal(h.ctx.orders_()[0].slipFileId,slipId);assert.equal(h.files.size,files);assert.equal(h.sent.length,sent);
 const docs=snapshot(h),again=clear();assert.equal(again.ok,true);assert.equal(again.data.order.archivedAt,first.data.order.archivedAt);assert.equal(snapshot(h),docs);assert.equal(again.data.order.slipFileId,undefined);assert.equal(again.data.order.qrHash,undefined);assert.equal(again.data.order.cancellation.voidedSale,undefined);
});
test('cleanup paid bundle test order reverses only its online sale and returns shared stock once',()=>{
 const {h,id,token,mark,clear}=setup({lines:[{docId:'bundle',qty:1}],status:'paid'});h.reserve(2,[{docId:'b',qty:1}]);h.submit(2);h.call('adminStatus',{token,id:h.keys(2).id,status:'paid'});const normal=JSON.stringify(h.ctx.orders_().find(o=>o.id===h.keys(2).id));mark(true);
 assert.equal(clear().ok,true);assert.equal(h.docs.has('onlineInventories/test/salesHistory/ONLINE-'+id),false);assert.equal(h.docs.has('onlineInventories/test/salesHistory/ONLINE-'+h.keys(2).id),true);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.equal(h.docs.get('onlineInventories/test/products/b').stock,4);assert.equal(h.docs.get('posEvents/event/products/a').stock,2);assert.equal(h.docs.get('posEvents/event/products/b').stock,5);assert.equal(JSON.stringify(h.ctx.orders_().find(o=>o.id===h.keys(2).id)),normal);assert.ok(h.ctx.orders_()[0].cancellation.voidedSale);
 assert.equal(clear().ok,true);assert.equal(h.docs.get('onlineInventories/test/products/b').stock,4);
});
test('cleanup preorder test order cancels sale without changing physical stock',()=>{const {h,mark,clear}=setup({lines:[{docId:'pre',qty:3}],status:'paid'});const before=h.docs.get('onlineInventories/test/products/pre').stock;mark(true);assert.equal(clear().ok,true);assert.equal(h.docs.get('onlineInventories/test/products/pre').stock,before);});
test('shipped marking does not affect inventory and cleanup requires explicit normal goods return',()=>{
 const {h,id,token,mark,clear}=setup();mark(true);for(const status of ['paid','packed','shipped'])assert.equal(h.call('adminStatus',{token,id,status,tracking:'TEST123TH'}).ok,true);
 const docs=snapshot(h);assert.equal(mark(false).ok,true);assert.equal(mark(true).ok,true);const before=JSON.stringify(h.ctx.orders_());assert.equal(clear({goodsReturned:true}).ok,false);assert.equal(snapshot(h),docs);assert.equal(JSON.stringify(h.ctx.orders_()),before);
 assert.equal(h.call('adminStatus',{token,id,status:'cancelled',reason:'ได้รับสินค้าคืนแล้ว',goodsReturned:true}).ok,true);assert.equal(clear().ok,true);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);
});
test('cleanup retry after cancellation stock commit but order Sheet failure never restores twice',()=>{
 const {h,mark,clear}=setup({status:'paid'});mark(true);h.failOrderSave(1);assert.equal(clear().ok,false);assert.equal(h.ctx.orders_()[0].status,'paid');assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.equal(clear().ok,true);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.equal(h.ctx.orders_()[0].status,'cancelled');assert.ok(h.ctx.orders_()[0].archivedAt);assert.equal(clear().ok,true);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);
});
test('cleanup retry after reservation Sheet failure preserves stock once and finishes archival',()=>{const {h,mark,clear}=setup();mark(true);h.failReservationSave(1);assert.equal(clear().ok,false);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.equal(clear().ok,true);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.ok(h.ctx.orders_()[0].archivedAt);});
test('cleanup retry after archive Sheet failure only retries archive',()=>{const {h,mark,clear}=setup();mark(true);h.failOrderSave(2);assert.equal(clear().ok,false);assert.equal(h.ctx.orders_()[0].status,'cancelled');assert.equal(h.ctx.orders_()[0].archivedAt,undefined);const calls=h.calls.length;assert.equal(clear().ok,true);assert.equal(h.calls.slice(calls).some(c=>c.route===':commit'),false);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);});
test('marking and cleanup require valid admin authorization and write lock',()=>{
 const {h,id,token}=setup(),before=JSON.stringify(h.ctx.orders_());for(const action of ['adminTestOrder','adminClearTestOrder'])assert.equal(h.call(action,{id,isTest:true}).code,'AUTH');assert.equal(JSON.stringify(h.ctx.orders_()),before);
 h.ctx.LockService.getScriptLock=()=>({tryLock:()=>false,hasLock:()=>false,releaseLock(){throw Error('unexpected');}});for(const action of ['adminTestOrder','adminClearTestOrder'])assert.equal(h.call(action,{token,id,isTest:true}).ok,false);assert.equal(JSON.stringify(h.ctx.orders_()),before);
});
