const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const C=require('../core.js');
const now=Date.parse('2026-12-10T12:00:00+07:00');
function order(id,status='pending',isTest=false){return {id,status,isTest,receivedAt:now,recipient:{name:'ลูกค้า '+id,contact:'X @test',email:'example@example.test',phone:'0812345678',address:'ที่อยู่ทดสอบ',postal:'10100'},items:[{name:'Sticker '+id,qty:1,price:20,person:'Akane',mode:'stock'}],goodsCents:2000,shippingCents:3000,totalCents:5000,shipping:'registered',emailStatus:'sent'};}
async function app(orders,options={}){
 const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'../admin.html'),'utf8'),{url:'https://test.invalid/shop/admin.html',runScripts:'outside-only',virtualConsole:new VirtualConsole()}),w=dom.window,requests=[],confirmations=[],state=structuredClone(orders);
 let active=0,maxActive=0,failed=false;w.Date.now=()=>now;w.SHOP_CONFIG={apiUrl:'https://api.invalid'};w.structuredClone=structuredClone;w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};w.confirm=text=>{confirmations.push(text);return options.confirm?.(text)??true;};
 w.sessionStorage.setItem('leftover-admin-token',(now+3600000)+'.'+'a'.repeat(64)+'.'+'b'.repeat(43));
 w.fetch=async(url,init)=>{const input=JSON.parse(init.body);requests.push(input);let result;
 if(input.action==='adminList')result={settings:C.settings(),catalog:[],inventoryReady:true,events:[],accounts:[],accountId:'',orders:structuredClone(state),reservationIssues:[]};
 else if(input.action==='adminSlip')result={slip:'data:image/jpeg;base64,AA=='};
 else if(['adminTestOrder','adminClearTestOrder'].includes(input.action)){
  active++;maxActive=Math.max(maxActive,active);await new Promise(r=>setTimeout(r,2));active--;
  if(options.authFailure){return {ok:true,json:async()=>({ok:false,error:'เซสชันหมดอายุ',code:'AUTH'})};}
  if(options.failOnce===input.id&&!failed){failed=true;return {ok:true,json:async()=>({ok:false,error:'เครือข่ายขัดข้อง'})};}
  const o=state.find(o=>o.id===input.id);if(input.action==='adminTestOrder')o.isTest=input.isTest;else {assert.equal(o.isTest,true);assert.notEqual(o.status,'shipped');o.status='cancelled';o.archivedAt=now;}
  result={order:structuredClone(o)};
 }else throw Error('unexpected action '+input.action);
 return {ok:true,json:async()=>({ok:true,data:result})};};
 w.eval(fs.readFileSync(path.join(__dirname,'../core.js'),'utf8'));w.eval(fs.readFileSync(path.join(__dirname,'../admin.js'),'utf8'));const flush=()=>new Promise(r=>setTimeout(r,20));await flush();
 return {w,dom,requests,confirmations,state,flush,maxActive:()=>maxActive,el:id=>w.document.getElementById(id),click:s=>w.document.querySelector(s).click(),close:()=>dom.window.close()};
}
test('test marker requires confirmation and unmarking changes no order status',async()=>{
 let accept=false;const a=await app([order('a')],{confirm:()=>accept});a.click('[data-detail="a"]');await a.flush();a.click('#test-order');await a.flush();assert.equal(a.el('test-order').checked,false);assert.equal(a.requests.filter(i=>i.action==='adminTestOrder').length,0);
 accept=true;a.click('#test-order');await a.flush();assert.equal(a.el('test-order').checked,true);assert.ok(a.w.document.querySelector('[data-clear-test]'));assert.equal(a.state[0].status,'pending');assert.match(a.el('orders').textContent,/ออร์เดอร์ทดสอบ/);
 const confirms=a.confirmations.length;a.click('#test-order');await a.flush();assert.equal(a.confirmations.length,confirms);assert.equal(a.state[0].isTest,false);assert.equal(a.state[0].status,'pending');assert.equal(a.w.document.querySelector('[data-clear-test]'),null);assert.equal(a.requests.filter(i=>i.action==='adminList').length,1);a.close();
});
test('single marked test cleanup confirms return and archives with authoritative response only',async()=>{
 const a=await app([order('a','paid',true),order('real','paid')]);a.click('[data-detail="a"]');await a.flush();a.click('[data-clear-test]');await a.flush();
 assert.match(a.confirmations[0],/ไม่ได้โอนเงินคืน/);assert.equal(a.state[0].status,'cancelled');assert.ok(a.state[0].archivedAt);assert.equal(a.state[1].status,'paid');assert.equal(a.w.document.querySelector('[data-detail="a"]'),null);assert.equal(a.requests.filter(i=>i.action==='adminList').length,1);assert.match(a.el('seller-summary').textContent,/20/);a.close();
});
test('shipped test cleanup is disabled with normal return explanation',async()=>{
 const a=await app([order('a','shipped',true)]);a.click('[data-detail="a"]');await a.flush();assert.equal(a.w.document.querySelector('[data-clear-test]').disabled,true);assert.match(a.el('detail').textContent,/ได้รับสินค้าคืน/);a.click('[data-clear-test]');assert.equal(a.requests.filter(i=>i.action==='adminClearTestOrder').length,0);a.close();
});
test('bulk cleanup processes only marked nonarchived nonshipped orders sequentially, regardless search',async()=>{
 const archived=order('old','cancelled',true);archived.archivedAt=now;const a=await app([order('real','paid'),order('a','paid',true),order('b','cancelled',true),order('sent','shipped',true),archived]);
 a.el('order-search').value='not visible';a.el('order-search').dispatchEvent(new a.w.Event('input'));a.click('#clear-test-orders');await a.flush();await a.flush();
 assert.deepEqual(a.requests.filter(i=>i.action==='adminClearTestOrder').map(i=>i.id),['a','b']);assert.equal(a.maxActive(),1);assert.match(a.confirmations[0],/2 รายการ/);assert.match(a.confirmations[0],/ข้ามรายการที่ส่งแล้ว 1/);assert.match(a.el('message').textContent,/ล้างออร์เดอร์ทดสอบแล้ว 2/);assert.equal(a.requests.filter(i=>i.action==='adminList').length,1);assert.equal(a.state[0].status,'paid');assert.equal(a.state[3].status,'shipped');a.close();
});
test('bulk failure stops without false success and retries only remaining orders',async()=>{
 const a=await app([order('a','paid',true),order('b','pending',true),order('c','pending',true)],{failOnce:'b'});a.click('#clear-test-orders');await a.flush();await a.flush();
 assert.deepEqual(a.requests.filter(i=>i.action==='adminClearTestOrder').map(i=>i.id),['a','b']);assert.match(a.el('message').textContent,/ล้างสำเร็จ 1 \/ 3/);assert.match(a.el('message').textContent,/หยุด/);assert.equal(a.el('clear-test-orders').disabled,false);
 a.click('#clear-test-orders');await a.flush();await a.flush();assert.deepEqual(a.requests.filter(i=>i.action==='adminClearTestOrder').map(i=>i.id),['a','b','b','c']);assert.match(a.el('message').textContent,/ล้างออร์เดอร์ทดสอบแล้ว 2/);assert.equal(a.requests.filter(i=>i.action==='adminList').length,1);a.close();
});
test('bulk cancellation makes no writes',async()=>{
 const a=await app([order('a','paid',true)],{confirm:()=>false});a.click('#clear-test-orders');await a.flush();assert.equal(a.requests.filter(i=>i.action==='adminClearTestOrder').length,0);assert.equal(a.state[0].status,'paid');a.close();
});
test('marking a shipped order keeps cleanup disabled after mutation redraw',async()=>{
 const a=await app([order('a','shipped')]);a.click('[data-detail="a"]');await a.flush();a.click('#test-order');await a.flush();assert.equal(a.state[0].isTest,true);assert.equal(a.el('test-order').checked,true);assert.equal(a.w.document.querySelector('[data-clear-test]').disabled,true);assert.equal(a.state[0].status,'shipped');a.close();
});
test('expired authorization during single or bulk cleanup clears private UI without null DOM errors',async()=>{
 for(const bulk of [false,true]){const a=await app([order('a','paid',true)],{authFailure:true});if(bulk)a.click('#clear-test-orders');else {a.click('[data-detail="a"]');await a.flush();a.click('[data-clear-test]');}await a.flush();assert.equal(a.el('admin').hidden,true);assert.equal(a.el('login').hidden,false);assert.equal(a.el('detail-dialog').open,false);assert.equal(a.el('detail').textContent,'');assert.match(a.el('message').textContent,/เซสชันหมดอายุ/);assert.equal(a.state[0].status,'paid');a.close();}
});
test('bulk busy state blocks settings, duplicate bulk requests and detail mutations',async()=>{
 const a=await app([order('a','paid',true),order('b','pending',true)]);a.click('#clear-test-orders');assert.equal(a.el('clear-test-orders').disabled,true);assert.equal(a.el('settings-open').disabled,true);a.click('#settings-open');assert.equal(a.el('settings-dialog').open,false);a.click('#clear-test-orders');await a.flush();await a.flush();assert.deepEqual(a.requests.filter(i=>i.action==='adminClearTestOrder').map(i=>i.id),['a','b']);assert.equal(a.el('settings-open').disabled,false);a.close();
});
