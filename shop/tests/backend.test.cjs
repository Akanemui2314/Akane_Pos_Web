const test=require('node:test'),assert=require('node:assert/strict');
const {harness}=require('./fixture.cjs');
test('canonical total includes registered/EMS once; browser prices ignored',()=>{const h=harness(),a=h.reserve(1,[{docId:'a',qty:1,price:0}], 'ems');assert.equal(a.ok,true);assert.equal(a.data.totalCents,6500);assert.equal(a.data.shippingCents,5000);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);});
test('reservation retry is idempotent and does not extend expiry',()=>{const h=harness(),first=h.reserve(1);h.advance(10000);const second=h.reserve(1);assert.equal(first.data.expiresAt,second.data.expiresAt);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);});
test('last stock cannot be reserved by two customers',()=>{const h=harness();assert.equal(h.reserve(1,[{docId:'a',qty:2}]).ok,true);assert.equal(h.reserve(2).ok,false);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,0);});
test('bundle plus individual aggregates shared physical stock',()=>{const h=harness();assert.equal(h.reserve(1,[{docId:'bundle',qty:2},{docId:'a',qty:1}]).ok,false);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);});
test('preorder remains orderable with zero physical stock',()=>{const h=harness(),r=h.reserve(1,[{docId:'pre',qty:3}]);assert.equal(r.ok,true);assert.equal(r.data.totalCents,81000);assert.equal(h.docs.get('onlineInventories/test/products/pre').stock,0);});
test('preorder deadline inclusive end of Dec12, closes Dec13 Bangkok',()=>{const h=harness();h.setTime(Date.parse('2026-12-12T23:59:59+07:00'));assert.equal(h.reserve(1,[{docId:'pre',qty:1}]).ok,true);h.setTime(Date.parse('2026-12-13T00:00:00+07:00'));assert.equal(h.reserve(2,[{docId:'pre',qty:1}]).ok,false);assert.equal(h.reserve(3,[{docId:'a',qty:1}]).ok,true);});
test('preorder cannot be bought before Dec9',()=>{const h=harness();h.setTime(Date.parse('2026-12-08T23:59:59+07:00'));assert.equal(h.reserve(1,[{docId:'pre',qty:1}]).ok,false);});
test('entire round closes at Dec16 Bangkok; Dec15 still works',()=>{const h=harness();h.setTime(Date.parse('2026-12-15T23:59:59+07:00'));assert.equal(h.reserve(1).ok,true);h.setTime(Date.parse('2026-12-16T00:00:00+07:00'));assert.equal(h.reserve(2).ok,false);assert.equal(h.submit(1).ok,false);});
test('expiry releases physical stock exactly once',()=>{const h=harness();h.reserve(1);h.advance(16*60000);h.ctx.maintenance();h.ctx.maintenance();assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.equal(h.docs.get('onlineReservations/'+h.keys(1).id).state,'expired');});
test('POS rollover cannot affect independent online cleanup',()=>{const h=harness();h.reserve(1);h.docs.set('posState/current',{activeEventId:'another'});h.advance(16*60000);h.ctx.maintenance();assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.equal(h.docs.get('posEvents/event/products/a').stock,2);assert.equal(h.ctx.reservationIssues_().length,0);});
test('Firestore transient failure retries atomically',()=>{const h=harness();h.failCommit();assert.equal(h.reserve(1).ok,true);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);});
test('recover when stock committed but Sheet update failed',()=>{const h=harness();h.failReservationSave(2);assert.equal(h.reserve(1).ok,false);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);assert.equal(h.reserve(1).ok,true);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);});
test('order submit retry saves one private order, one slip and no extra deduction',()=>{const h=harness();h.reserve(1);assert.equal(h.submit(1).ok,true);assert.equal(h.submit(1).ok,true);assert.equal(h.ctx.orders_().length,1);assert.equal(h.files.size,1);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);assert.equal(h.sent.length,2);assert.equal(h.sent[0].to,'dyzaza077@gmail.com');assert.equal(h.sent[1].to,'customer@example.test');});
test('email failure preserves order and retries later',()=>{const h=harness();h.reserve(1);h.failEmail();assert.equal(h.submit(1).ok,true);assert.equal(h.ctx.orders_()[0].emailStatus,'pending');assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);});
test('cleanup never returns stock of submitted pending-payment order',()=>{const h=harness();h.reserve(1);h.submit(1);h.advance(20*60000);h.ctx.maintenance();assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);});
test('expired reservation cannot submit and forged token cannot read/cancel',()=>{const h=harness();h.reserve(1);assert.equal(h.call('cancelReservation',{...h.keys(1),reservationToken:'forged'}).ok,false);h.advance(16*60000);assert.equal(h.submit(1).ok,false);});
test('duplicate QR/image is rejected across separate orders',()=>{const h=harness();h.reserve(1);h.submit(1);h.reserve(2);assert.equal(h.call('submit',{...h.keys(2),recipient:h.recipient,slip:h.slip(1)}).ok,false);assert.equal(h.ctx.orders_().length,1);});
test('missing recipient or unreadable slip does not save order',()=>{const h=harness();h.reserve(1);assert.equal(h.call('submit',{...h.keys(1),recipient:{},slip:h.slip(1)}).ok,false);assert.equal(h.call('submit',{...h.keys(1),recipient:h.recipient,slip:{...h.slip(1),qrText:''}}).ok,false);assert.equal(h.ctx.orders_().length,0);});
test('public catalog has no orders, tokens, address or slip contents',()=>{const h=harness();h.reserve(1);h.submit(1);const text=h.ctx.doGet({parameter:{action:'catalog'}}).text;for(const privateValue of ['คนทดสอบ','0812345678','secret-test-key','SYNTHETIC-QR','file-0'])assert.equal(text.includes(privateValue),false);assert.equal(h.call('adminList').ok,false);assert.equal(h.call('adminDetail',{id:h.keys(1).id}).ok,false);});
test('paid confirmation records goods-only online sale without deducting twice',()=>{const h=harness();h.reserve(1);h.submit(1);const token=h.admin(),input={token,id:h.keys(1).id,status:'paid'};assert.equal(h.call('adminStatus',input).ok,true);assert.equal(h.call('adminStatus',input).ok,true);const sale=h.docs.get('onlineInventories/test/salesHistory/ONLINE-'+input.id);assert.equal(sale.totalAmount,15);assert.equal(sale.shippingAmount,30);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);assert.equal(h.ctx.orders_()[0].status,'paid');});
test('cancel pending and paid orders returns stock once',()=>{const h=harness();h.reserve(1);h.submit(1);const token=h.admin();assert.equal(h.call('adminStatus',{token,id:h.keys(1).id,status:'cancelled',reason:'ทดสอบระบบ'}).ok,true);assert.equal(h.call('adminStatus',{token,id:h.keys(1).id,status:'cancelled',reason:'ทดสอบระบบ'}).ok,true);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);h.reserve(2);h.submit(2);h.call('adminStatus',{token,id:h.keys(2).id,status:'paid'});assert.equal(h.call('adminStatus',{token,id:h.keys(2).id,status:'cancelled',reason:'ทดสอบระบบ'}).ok,true);});
test('settings and admin cannot be changed without valid unexpired login',()=>{const h=harness();assert.equal(h.call('adminSettings',{settings:{...h.settings,enabled:false}}).ok,false);const token=h.admin();h.advance(9*3600000);assert.equal(h.call('adminList',{token}).ok,false);});
test('sheet cells escape spreadsheet formula injection',()=>{const h=harness();assert.equal(h.ctx.cell_('=IMPORTXML("x")'),'\'=IMPORTXML("x")');assert.equal(h.ctx.cell_('+123'),"'+123");assert.equal(h.ctx.cell_('normal'),'normal');});
test('Google portal rejects anonymous and different Google accounts',()=>{const h=harness();for(const email of ['', 'other@example.test']){h.ctx.Session={getActiveUser:()=>({getEmail:()=>email})};const result=JSON.parse(h.ctx.doGet({parameter:{action:'adminPortal'}}).text);assert.equal(result.ok,false);}});
test('Google owner portal mints a short-lived session, never embeds the admin key',()=>{const h=harness();h.ctx.Session={getActiveUser:()=>({getEmail:()=> 'dyzaza077@gmail.com'})};h.ctx.HtmlService={createHtmlOutput:html=>({html,setTitle(){return this;}})};const result=h.ctx.doGet({parameter:{action:'adminPortal'}});assert.equal(result.html.includes('secret-test-key'),false);assert.ok(result.html.includes('Akane_Pos_Web/shop/admin.html#session='));const match=/session=([^"<]+)/.exec(result.html),token=decodeURIComponent(match[1]);assert.equal(h.call('adminList',{token}).ok,true);h.advance(8*3600000+1);assert.equal(h.call('adminList',{token}).ok,false);});
test('online checkout, paid sale and cancellation leave every POS document unchanged',()=>{
 const h=harness(),before=JSON.stringify([...h.docs].filter(([k])=>k.startsWith('posEvents/')||k==='posState/current')),token=h.admin();
 h.reserve(1,[{docId:'bundle',qty:1},{docId:'pre',qty:2}]);h.submit(1);
 assert.equal(h.call('adminStatus',{token,id:h.keys(1).id,status:'paid'}).ok,true);
 const o=h.ctx.orders_()[0];assert.equal(o.goodsCents,56000);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);assert.equal(h.docs.get('onlineInventories/test/products/pre').stock,0);
 assert.deepEqual(require('../core.js').sellers(o.items),{Akane:2000,Notton:54000});
 assert.equal(h.call('adminStatus',{token,id:o.id,status:'cancelled',reason:'ทดสอบ'}).ok,true);
 assert.equal(h.docs.has('onlineInventories/test/salesHistory/ONLINE-'+o.id),false);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.equal(h.docs.get('onlineInventories/test/products/b').stock,5);
 assert.equal(JSON.stringify([...h.docs].filter(([k])=>k.startsWith('posEvents/')||k==='posState/current')),before);
});
test('paid cancellation retry after Sheet failure returns stock only once and preserves original sale',()=>{
 const h=harness(),token=h.admin();h.reserve(1);h.submit(1);h.call('adminStatus',{token,id:h.keys(1).id,status:'paid'});
 h.failOrderSave(1);const input={token,id:h.keys(1).id,status:'cancelled',reason:'ทดสอบ retry'};
 assert.equal(h.call('adminStatus',input).ok,false);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);
 assert.equal(h.call('adminStatus',input).ok,true);assert.equal(h.call('adminStatus',input).ok,true);
 assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);assert.equal(h.ctx.orders_()[0].cancellation.voidedSale.totalAmount,15);
});
test('cancel requires reason and shipped goods require explicit return confirmation',()=>{
 const h=harness(),token=h.admin();h.reserve(1);h.submit(1);const change=(status,args={})=>h.call('adminStatus',{token,id:h.keys(1).id,status,...args});
 assert.equal(change('cancelled').ok,false);change('paid');change('packed');change('shipped',{tracking:'TEST123'});
 assert.equal(change('cancelled',{reason:'คืนสินค้า'}).ok,false);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);
 assert.equal(change('cancelled',{reason:'คืนสินค้า',goodsReturned:true}).ok,true);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);
});
test('archive and restore only cancelled orders without losing records, slips or restoring stock twice',()=>{
 const h=harness(),token=h.admin();h.reserve(1);h.submit(1);const input={token,id:h.keys(1).id,archived:true};
 assert.equal(h.call('adminArchive',input).ok,false);h.call('adminStatus',{...input,status:'cancelled',reason:'ทดสอบ'});
 for(const archived of [true,true,false,true,false])assert.equal(h.call('adminArchive',{...input,archived}).ok,true);
 assert.equal(h.ctx.orders_().length,1);assert.equal(h.files.size,1);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,2);
 assert.equal(h.call('adminDetail',{token,id:input.id}).ok,true);
});
test('edit recipient and tracking validates fields, keeps audit and never changes money, items or stock',()=>{
 const h=harness(),token=h.admin();h.reserve(1);h.submit(1);const before=h.ctx.orders_()[0],input={token,id:before.id,recipient:{...h.recipient,name:'แก้ชื่อ',note:'แก้โน้ต'},tracking:'TEST456',totalCents:0,items:[]};
 assert.equal(h.call('adminEdit',{...input,recipient:{name:'invalid'}}).ok,false);
 assert.equal(h.call('adminEdit',input).ok,true);const after=h.ctx.orders_()[0];assert.equal(after.recipient.name,'แก้ชื่อ');assert.equal(after.totalCents,before.totalCents);assert.deepEqual(after.items,before.items);assert.equal(after.audit[0].previousRecipient.name,h.recipient.name);assert.equal(h.docs.get('onlineInventories/test/products/a').stock,1);
 for(const action of ['adminEdit','adminArchive','adminInventory'])assert.equal(h.call(action,{...input,token:'forged'}).ok,false);
});
test('independent inventory initialization is idempotent and never writes POS stock',()=>{
 const h=harness({legacy:true}),before=JSON.stringify([...h.docs]),token=h.admin();assert.equal(h.reserve(1).ok,false);
 assert.equal(h.call('adminInventory',{token}).ok,true);const id=h.properties.get('ONLINE_INVENTORY_ID');assert.ok(id);
 assert.equal(h.call('adminInventory',{token}).data.inventoryId,id);assert.equal(h.docs.get('posEvents/event/products/a').stock,2);
 assert.equal(h.reserve(1).ok,true);assert.equal(h.docs.get('onlineInventories/'+id+'/products/a').stock,1);assert.equal(h.docs.get('posEvents/event/products/a').stock,2);
 assert.equal(JSON.stringify([...h.docs].filter(([k])=>!k.startsWith('online'))),before);
});
test('migration preserves old order and moves only its online sale away from POS, retry safe',()=>{
 const h=harness(),token=h.admin();h.reserve(1);h.submit(1);h.call('adminStatus',{token,id:h.keys(1).id,status:'paid'});
 const o=h.ctx.orders_()[0],oldSource={id:'event',revision:'',path:'posEvents/event/products'};o.source=oldSource;h.ctx.writeOrder_(o);const hold=h.ctx.findRow_('Reservations',o.id).data;hold.source=oldSource;h.ctx.saveHold_(hold);
 const oldSale='posEvents/event/salesHistory/ONLINE-'+o.id,newSale='onlineInventories/test/salesHistory/ONLINE-'+o.id;
 h.docs.set(oldSale,h.docs.get(newSale));h.docs.delete(newSale);h.docs.get('posEvents/event/products/a').stock=1;
 h.docs.set('posEvents/event/salesHistory/physical',{id:'physical',totalAmount:500});h.properties.delete('ONLINE_INVENTORY_ID');
 h.failOrderSave(1);assert.equal(h.call('adminInventory',{token}).ok,false);assert.equal(h.docs.get('posEvents/event/products/a').stock,2);
 assert.equal(h.call('adminInventory',{token}).ok,true);const id=h.properties.get('ONLINE_INVENTORY_ID');assert.equal(h.ctx.orders_()[0].source.inventoryId,id);assert.equal(h.docs.get('onlineInventories/'+id+'/products/a').stock,1);
 assert.equal(h.docs.has(oldSale),false);assert.ok(h.docs.has('onlineInventories/'+id+'/salesHistory/ONLINE-'+o.id));assert.equal(h.docs.get('posEvents/event/salesHistory/physical').totalAmount,500);
 assert.equal(h.call('adminStatus',{token,id:o.id,status:'cancelled',reason:'ทดสอบหลังย้าย'}).ok,true);assert.equal(h.docs.get('onlineInventories/'+id+'/products/a').stock,2);assert.equal(h.docs.get('posEvents/event/products/a').stock,2);
});
test('Google identity gives owner and friend the same full admin session only after server verification',()=>{
 for(const email of ['dyzaza077@gmail.com','tkparisa@gmail.com']){
  const h=harness(),idToken='google.verified.signature';h.properties.set('GOOGLE_IDENTITY_AUDIENCE','trusted-client');h.googleTokens.set(idToken,{aud:'trusted-client',iss:'https://accounts.google.com',sub:'google-user',email,email_verified:true,iat:Date.parse('2026-12-09T12:00:00+07:00')/1000,exp:Date.parse('2026-12-09T13:00:00+07:00')/1000});
  const result=h.call('googleLogin',{idToken});assert.equal(result.ok,true);const token=result.data.token;
  h.reserve(1);h.submit(1);assert.equal(h.call('adminDetail',{token,id:h.keys(1).id}).ok,true);assert.equal(h.call('adminSettings',{token,settings:h.settings}).ok,true);assert.equal(h.call('adminStatus',{token,id:h.keys(1).id,status:'paid'}).ok,true);assert.equal(h.call('adminStatus',{token,id:h.keys(1).id,status:'cancelled',reason:'ทดสอบสิทธิ์'}).ok,true);assert.equal(h.call('adminArchive',{token,id:h.keys(1).id,archived:true}).ok,true);
 }
});
test('Google identity rejects forged tokens, wrong audience, unknown email, issuer and expired/unverified identities',()=>{
 const h=harness(),idToken='google.verified.signature',now=Date.parse('2026-12-09T12:00:00+07:00')/1000,valid={aud:'trusted-client',iss:'https://accounts.google.com',sub:'google-user',email:'tkparisa@gmail.com',email_verified:'true',iat:now,exp:now+3600};h.properties.set('GOOGLE_IDENTITY_AUDIENCE','trusted-client');
 assert.equal(h.call('googleLogin',{idToken}).ok,false);
 for(const changes of [{aud:'attacker-client'},{iss:'attacker.test'},{email:'other@gmail.com'},{email_verified:false},{exp:now},{exp:'invalid'},{iat:now+120},{sub:''}]){h.googleTokens.set(idToken,{...valid,...changes});assert.equal(h.call('googleLogin',{idToken}).ok,false);}
 h.properties.delete('GOOGLE_IDENTITY_AUDIENCE');h.googleTokens.set(idToken,valid);assert.equal(h.call('googleLogin',{idToken}).ok,false);
});
