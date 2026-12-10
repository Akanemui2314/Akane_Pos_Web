const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {harness}=require('./fixture.cjs');
const {JSDOM,VirtualConsole}=require('jsdom');
function order(h,n=1){assert.equal(h.reserve(n).ok,true);const sent=h.submit(n);assert.equal(sent.ok,true);return sent.data;}
function track(h,o){return h.call('trackOrder',{orderNumber:o.orderNumber});}
test('tracking requires the random order code and exposes only customer-safe fields',()=>{
 const h=harness(),o=order(h);assert.match(o.orderNumber,/^YL[A-Z0-9]{8}TH$/);
 const good=track(h,{orderNumber:' '+o.orderNumber.toLowerCase()+' '});assert.equal(good.ok,true);assert.deepEqual(Object.keys(good.data).sort(),['orderNumber','status','receivedAt','updatedAt','shipping','tracking','items','goodsCents','shippingCents','totalCents'].sort());
 const serialized=JSON.stringify(good.data);for(const secret of ['recipient','slipFileId','imageHash','qrHash',h.recipient.phone,h.recipient.address,h.recipient.email])assert.equal(serialized.includes(secret),false);
 const badCode=h.call('trackOrder',{orderNumber:'YL00000000TH'}),invalid=h.call('trackOrder',{orderNumber:'not-a-code'});
 assert.equal(badCode.ok,false);assert.equal(invalid.error,badCode.error);
});
test('tracking returns current admin status and tracking without granting admin access',()=>{
 const h=harness(),o=order(h),token=h.admin();for(const status of ['paid','packed','shipped'])assert.equal(h.call('adminStatus',{token,id:o.id,status,tracking:'EX123456789TH'}).ok,true);
 const result=track(h,o);assert.equal(result.data.status,'shipped');assert.equal(result.data.tracking,'EX123456789TH');assert.equal(h.call('adminList',{token:o.orderNumber}).ok,false);
});
test('tracking keeps separate orders isolated and rechecks the code on stale or corrupted lookup',()=>{
 const h=harness(),a=order(h),b=order(h,2),first=h.ctx.findRow_('Orders',a.id).data,second=h.ctx.findRow_('Orders',b.id).data;
 second.recipient.email='other@example.test';second.items[0].name='SECOND ORDER';h.ctx.writeOrder_(second);h.ctx.ensureOrderLookup_(second);
 assert.notEqual(a.orderNumber,b.orderNumber);assert.equal(track(h,a).data.items[0].name,'Sticker A');assert.equal(track(h,b).data.items[0].name,'SECOND ORDER');
 const lookup=h.docs.get('onlineOrderLookup/'+h.ctx.hash_(a.orderNumber));lookup.orderId=b.id;
 assert.equal(track(h,a).ok,false);assert.equal(track(h,b).ok,true);
});
test('tracking limits repeated guesses for a missing code without locking unrelated orders',()=>{
 const h=harness(),o=order(h),missing={orderNumber:'YL00000000TH'};for(let n=0;n<10;n++)assert.equal(track(h,missing).ok,false);
 assert.match(track(h,missing).error,/5 นาที/);assert.equal(track(h,o).ok,true);
});
async function page(respond,hash=''){
 const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'../track.html'),'utf8'),{url:'https://example.test/shop/track.html'+hash,runScripts:'outside-only',virtualConsole:new VirtualConsole()}),w=dom.window,requests=[];
 w.SHOP_CONFIG={apiUrl:'https://api.test/exec'};w.fetch=async(url,init)=>{requests.push({url,input:JSON.parse(init.body)});return {ok:true,json:async()=>respond(requests.at(-1).input)}};
 w.eval(fs.readFileSync(path.join(__dirname,'../core.js'),'utf8'));w.eval(fs.readFileSync(path.join(__dirname,'../track.js'),'utf8'));
 const form=w.document.querySelector('form'),submit=()=>{form.dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));return new Promise(r=>setTimeout(r,5));};
 return {w,dom,form,requests,submit,el:id=>w.document.getElementById(id)};
}
test('tracking page removes code fragment, posts credentials and renders text safely without storage',async()=>{
 const o={orderNumber:'YLAB12CD34TH',status:'shipped',shipping:'ems',tracking:'EX123456789TH',items:[{name:'<img src=x onerror=alert(1)>',qty:2,mode:'preorder'}],goodsCents:3000,shippingCents:5000,totalCents:8000};
 const p=await page(()=>({ok:true,data:o}),'#order=ylab12cd34th');assert.equal(p.w.location.hash,'');assert.equal(p.el('tracking-code').value,o.orderNumber);assert.equal(p.form.elements.email,undefined);await p.submit();
 assert.deepEqual(p.requests[0].input,{action:'trackOrder',orderNumber:o.orderNumber});assert.equal(p.requests[0].url,'https://api.test/exec');
 const result=p.el('tracking-result');assert.equal(result.hidden,false);assert.match(result.textContent,/จัดส่งแล้ว/);assert.match(result.textContent,/EX123456789TH/);assert.match(result.textContent,/<img src=x/);assert.equal(result.querySelector('img'),null);assert.equal(p.w.localStorage.length,0);assert.equal(p.w.sessionStorage.length,0);assert.equal(p.w.location.search,'');p.dom.window.close();
});
test('failed lookup and edited credentials clear previous order details and permit retry',async()=>{
 let fails=false;const p=await page(()=>fails?{ok:false,error:'ไม่พบคำสั่งซื้อ'}:{ok:true,data:{orderNumber:'YLAB12CD34TH',status:'pending',items:[],goodsCents:100,shippingCents:3000,totalCents:3100}});
 p.el('tracking-code').value='YLAB12CD34TH';await p.submit();assert.equal(p.el('tracking-result').hidden,false);
 p.el('tracking-code').value='YLZZ12CD34TH';p.el('tracking-code').dispatchEvent(new p.w.Event('input',{bubbles:true}));assert.equal(p.el('tracking-result').hidden,true);assert.equal(p.el('tracking-result').textContent,'');fails=true;await p.submit();assert.equal(p.el('tracking-result').hidden,true);assert.match(p.el('tracking-message').textContent,/ไม่พบ/);assert.equal(p.el('tracking-submit').disabled,false);p.dom.window.close();
});
test('editing credentials while a lookup is pending never reveals its stale result',async()=>{
 let resolve;const pending=new Promise(r=>resolve=r),p=await page(()=>pending);p.el('tracking-code').value='YLAB12CD34TH';
 const submitted=p.submit();p.el('tracking-code').value='YLZZ12CD34TH';p.el('tracking-code').dispatchEvent(new p.w.Event('input',{bubbles:true}));
 resolve({ok:true,data:{orderNumber:'YLAB12CD34TH',status:'shipped',tracking:'PRIVATE-OLD',items:[],totalCents:100,goodsCents:100,shippingCents:0}});await submitted;
 assert.equal(p.el('tracking-result').hidden,true);assert.equal(p.el('tracking-result').textContent,'');assert.equal(p.el('tracking-submit').disabled,false);p.dom.window.close();
});
test('customer tracking shows combined-shipping method without mislabelling it registered or EMS',async()=>{
 const p=await page(()=>({ok:true,data:{orderNumber:'YLAB12CD34TH',status:'pending',shipping:'combined',tracking:'',items:[{name:'Sticker A',qty:1,mode:'stock'}],goodsCents:1500,shippingCents:0,totalCents:1500}}));p.el('tracking-code').value='YLAB12CD34TH';await p.submit();const text=p.el('tracking-result').textContent;assert.match(text,/วิธีจัดส่ง: ส่งพร้อมพรีออร์เดอร์ก่อนหน้า/);assert.equal(text.includes('ไปรษณีย์ลงทะเบียน'),false);assert.equal(text.includes('EMS'),false);assert.match(text,/ค่าจัดส่ง.*0\.00/s);assert.match(text,/ยอดรวม.*15/s);p.dom.window.close();
});
