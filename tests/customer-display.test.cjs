const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {publisher,validFrame,validKey,randomKey}=require('../customer-display.js');
const {createStore}=require('./harness.cjs');
const tick=()=>new Promise(r=>setTimeout(r,20));
const key=randomKey();
const idle={state:'idle',amountCents:9000,receiverName:'ทดสอบ',qrPayload:''};
test('display keys are cryptographically generated and validated',()=>{assert(validKey(key));assert(!validKey('test'));assert.notEqual(randomKey(),key)});
test('100 same-turn updates coalesce; no sales or stock writes',async()=>{const s=createStore(),p=publisher(s.api,key);await p.start();for(let i=0;i<100;i++)p.send({...idle,amountCents:i});await tick();assert.equal(s.docs.get('customerDisplays/'+key).frame.amountCents,99);assert.equal(s.writes.length,2);assert([...s.docs.keys()].every(k=>k.startsWith('customerDisplays/')));p.stop()});
test('new cashier takes idle display; old cashier cannot overwrite',async()=>{const s=createStore(),a=publisher(s.api,key),b=publisher(s.api,key);await a.start();a.send(idle);await tick();await b.start();b.send({...idle,amountCents:2500});await tick();a.send({...idle,amountCents:9999});await tick();assert.equal(s.docs.get('customerDisplays/'+key).frame.amountCents,2500);a.stop();b.stop()});
test('takeover is refused during live payment',async()=>{const s=createStore(),a=publisher(s.api,key),b=publisher(s.api,key);await a.start();a.send({...idle,state:'payment',qrPayload:'000201test'});await tick();await assert.rejects(b.start(),/กำลังแสดงยอด/);a.stop();b.stop()});
test('expired payment allows device switch',async()=>{const s=createStore();s.put('customerDisplays',key,{owner:'old',frame:{state:'payment',expiresAt:Date.now()-1}});const p=publisher(s.api,key);await p.start();p.stop()});
test('transport failure is isolated and later delivery can recover',async()=>{const s=createStore(),messages=[],p=publisher(s.api,key,m=>messages.push(m));await p.start();s.fail();p.send(idle);await tick();assert(messages.some(m=>m.includes('ไม่สำเร็จ')));p.send(idle);await tick();assert(s.docs.get('customerDisplays/'+key).frame);p.stop()});
test('invalid expired future or unsafe payment frames fail closed',()=>{const base={...idle,version:1,sequence:1,expiresAt:Date.now()+30000};assert(validFrame(base));for(const patch of [{expiresAt:Date.now()-1},{expiresAt:Date.now()+90000},{amountCents:-1},{amountCents:NaN},{sequence:0},{state:'unknown'},{state:'payment',qrPayload:''}])assert(!validFrame({...base,...patch}))});
test('customer page is read-only and has no order/stock subscription',()=>{const s=fs.readFileSync(require.resolve('../customer.html'),'utf8');assert(!/runTransaction|setDoc|updateDoc|deleteDoc|salesHistory|collection\(/.test(s));assert(s.includes('includeMetadataChanges:true'));assert(s.includes("addEventListener('offline'"));assert(s.includes('document.hidden'));assert(s.includes('next.sequence<lastSequence'))});
const {createApp}=require('./harness.cjs');
function setupCheckout(a){a.set('accountsStatus','ready');a.set('savedAccounts',[{docId:'qa',name:'QA',promptpay:'0812345678',isDefault:true}]);a.exec('activeAccount=savedAccounts[0]');a.w.addToCart('a');a.w.openPaymentModal();}
test('cashier publishes exact original QR payload; refresh/cash/cancel are synchronized',async()=>{const a=createApp(),frames=[];try{a.w.__frames=frames;a.exec('customerPublisher={send:f=>window.__frames.push(f)}');setupCheckout(a);assert.equal(frames.at(-1).state,'payment');assert.equal(frames.at(-1).amountCents,4000);assert.equal(frames.at(-1).qrPayload,a.qrs.at(-1).value);a.w.refreshQRCode();assert.equal(frames.at(-1).qrPayload,a.qrs.at(-1).value);a.w.setPaymentMethod('cash');assert.equal(frames.at(-1).state,'cash');assert.equal(frames.at(-1).qrPayload,'');a.w.closePaymentModal();assert.equal(frames.at(-1).state,'idle');assert.equal(a.store.writes.length,0)}finally{a.close()}});
test('successful order sends paid once; rejected transaction never sends paid',async()=>{for(const fail of [false,true]){const a=createApp(),frames=[];try{a.w.__frames=frames;a.exec('customerPublisher={send:f=>window.__frames.push(f)}');setupCheckout(a);if(fail)a.store.fail();await a.w.confirmPayment();assert.equal(frames.filter(f=>f.state==='paid').length,fail?0:1);assert.equal(a.store.docs.get('products/a').stock,fail?10:9)}finally{a.close()}}});
function createViewer(){
 const {JSDOM}=require('jsdom'),vm=require('vm');
 const source=fs.readFileSync(require.resolve('../customer.html'),'utf8');
 const dom=new JSDOM(source,{url:'https://test.invalid/customer.html#'+key,runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,ctx=dom.getInternalVMContext();let callback;
 w.CustomerDisplay={validKey,validFrame};w.initializeApp=x=>x;w.getFirestore=x=>x;w.doc=()=>key;w.onSnapshot=(_ref,_options,ok)=>{callback=ok;return()=>{}};
 w.QRious=function(){};w.HTMLCanvasElement.prototype.getContext=()=>({clearRect(){}});
 Object.defineProperty(w.navigator,'onLine',{value:true,configurable:true});
 const code=source.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/import .*?;\n/g,'');vm.runInContext(code,ctx);
 return {w,dom,emit(data,fromCache=false){callback({exists:()=>!!data,data:()=>data,metadata:{fromCache}})},close(){w.close()},visible(){return !w.document.getElementById('payment').hidden},qrVisible(){return !w.document.getElementById('qr').hidden},text(){return w.document.getElementById('status').textContent},amount(){return w.document.getElementById('amount').textContent}};
}
const paymentFrame=(sequence=1)=>({...idle,version:1,writerId:'owner',sequence,state:'payment',qrPayload:'000201test',expiresAt:Date.now()+30000});
test('customer rejects cached/expired data and hides QR immediately when offline',()=>{const v=createViewer();try{v.emit({owner:'owner',frame:paymentFrame()},true);assert(!v.visible());v.emit({owner:'owner',frame:paymentFrame()});assert(v.visible());Object.defineProperty(v.w.navigator,'onLine',{value:false});v.w.dispatchEvent(new v.w.Event('offline'));assert(!v.visible());assert(!v.qrVisible());}finally{v.close()}});
test('customer ignores out-of-order and wrong-controller frames',()=>{const v=createViewer();try{v.emit({owner:'owner',frame:paymentFrame(5)});v.emit({owner:'owner',frame:{...paymentFrame(4),amountCents:1}});assert.match(v.amount(),/90/);v.emit({owner:'new',frame:paymentFrame(6)});assert(!v.visible(),'ownership change must clear previous QR')}finally{v.close()}});
test('customer cash, paid and cancelled states never leave a QR visible',()=>{const v=createViewer();try{for(const state of ['cash','paid','idle']){v.emit({owner:'owner',frame:{...paymentFrame(2),state,qrPayload:''}});assert(!v.qrVisible());assert.equal(v.visible(),state==='cash')}}finally{v.close()}});
