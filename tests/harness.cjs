const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM, VirtualConsole } = require('jsdom');
const root = path.resolve(__dirname, '..');
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const exercised = new Set(), instrumentable = new Set(), tracking = { current:null }, functionCases = new Map();
const sourceFunctions = [...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/(?:async )?function (\w+)\(/g)].map(m=>m[1]);
const fixtures = () => [
  {docId:'a',name:'อะคริลิก A',price:40,stock:10,category:'Acrylic',person:'Akane',sortOrder:0},
  {docId:'b',name:'โปสการ์ด B',price:30,stock:4,category:'postcard',person:'Notton',sortOrder:1},
  {docId:'c',name:'Sticker C',price:10,stock:0,category:'sticker',person:'Akane',sortOrder:2},
  {docId:'set',name:'เซ็ต AB',kind:'bundle',price:90,category:'เซ็ตโปรโมชั่น',components:[{docId:'a',qty:2},{docId:'b',qty:1}],sortOrder:3}
];
function createStore() {
  const docs = new Map(), listeners = new Map(), writes = [];
  let serial = 0, failNext = null, tail = Promise.resolve();
  const snapshot = ref => ({id:ref.split('/').at(-1), ref, exists:()=>docs.has(ref), data:()=>clone(docs.get(ref))});
  const collectionSnapshot = name => ({docs:[...docs.keys()].filter(k=>k.startsWith(name+'/')&&!k.slice(name.length+1).includes('/')).map(snapshot),forEach(fn){this.docs.forEach(fn)}});
  function notify() { for (const [name, callbacks] of listeners) for (const {ok} of callbacks) ok(collectionSnapshot(name)); }
  function commit(ops) {
    if (failNext) { const error = new Error(failNext); failNext = null; throw error; }
    const next = new Map(docs);
    for (const [op,ref,data] of ops) {
      if (op === 'update' && !next.has(ref)) throw new Error('not-found: '+ref);
      if (op === 'delete') next.delete(ref); else next.set(ref, op === 'update' ? {...next.get(ref),...clone(data)} : clone(data));
    }
    docs.clear(); for (const [key,value] of next) docs.set(key,value);
    writes.push(...clone(ops)); queueMicrotask(notify);
  }
  return {
    docs,listeners,writes,snapshot,notify,
    fail(message='permission-denied'){failNext=message},
    put(collection,id,data){docs.set(collection+'/'+id,clone(data))},
    emitError(collection,message='unavailable'){for(const l of listeners.get(collection)||[])l.error?.(new Error(message))},
    api:{
      db:{testOnly:true}, fbCollection:(_db,name)=>name,
      fbDoc:(...args)=>args.length===1?args[0]+'/generated-'+(++serial):args.slice(1).join('/'),
      fbOnSnapshot:(name,ok,error)=>{const entries=listeners.get(name)||[];const entry={ok,error};entries.push(entry);listeners.set(name,entries);ok(collectionSnapshot(name));return()=>{const list=listeners.get(name)||[];const index=list.indexOf(entry);if(index>=0)list.splice(index,1)}},
      fbGetDocs:async name=>collectionSnapshot(name),
      fbAddDoc:async(name,data)=>{const ref=name+'/generated-'+(++serial);commit([['set',ref,data]]);return {id:ref.split('/').at(-1)}},
      fbSetDoc:async(ref,data)=>commit([['set',ref,data]]),fbUpdateDoc:async(ref,data)=>commit([['update',ref,data]]),fbDeleteDoc:async ref=>commit([['delete',ref]]),
      fbWriteBatch:()=>{const ops=[];return {update:(r,d)=>ops.push(['update',r,d]),set:(r,d)=>ops.push(['set',r,d]),delete:r=>ops.push(['delete',r]),commit:async()=>commit(ops)}},
      fbRunTransaction:(_db,fn)=>{
        const operation=tail.then(async()=>{const ops=[];let wrote=false;
          const result=await fn({get:async ref=>{if(wrote)throw Error('Firestore reads must precede writes');return snapshot(ref)},update:(r,d)=>{wrote=true;ops.push(['update',r,d])},set:(r,d)=>{wrote=true;ops.push(['set',r,d])},delete:r=>{wrote=true;ops.push(['delete',r])}});
          commit(ops);return result;
        });tail=operation.catch(()=>{});return operation;
      }
    }
  };
}
function createApp(options={}) {
  const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
  const errors=[], alerts=[], fetches=[], qrs=[], charts=[], downloads=[];
  const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',e=>errors.push(e.message));
  const dom=new JSDOM(html,{url:'https://test.invalid/index.html',runScripts:'outside-only',virtualConsole,pretendToBeVisual:true});
  const w=dom.window, context=dom.getInternalVMContext(), store=createStore();
  w.sessionStorage.setItem('isLoggedIn','true');w.tailwind={};w.TextEncoder=TextEncoder;
  w.alert=message=>alerts.push(String(message));w.confirm=()=>options.confirm!==false;w.prompt=()=>null;
  w.fetch=async(...args)=>{fetches.push(clone(args));return {ok:true}};
  w.QRious=function(config){qrs.push(config)};
  w.Chart=function(element,config){charts.push(config);this.destroy=()=>{}};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLElement.prototype.setPointerCapture=function(){};
  w.HTMLCanvasElement.prototype.getContext=()=>({clearRect(){},drawImage(){}});
  w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/webp;base64,TEST';
  w.Image=class {naturalWidth=600;naturalHeight=400;set src(value){queueMicrotask(()=>{if(value==='bad')this.onerror?.();else this.onload?.()})}};
  w.HTMLAnchorElement.prototype.click=function(){downloads.push({href:this.href,download:this.download})};
  const scripts=[...w.document.querySelectorAll('script:not([src]):not([type="module"])')];
  for(const script of scripts)new vm.Script(script.textContent,{filename:'index-inline.js'}).runInContext(context);
  const exec=source=>vm.runInContext(source,context);
  const set=(name,value)=>{w.__testValue=clone(value);exec(name+'=window.__testValue');delete w.__testValue};
  const seed=(items=fixtures(), sales=[])=>{
    store.docs.clear();for(const p of items){const {docId,...data}=p;store.put('products',docId,data)}
    for(const sale of sales){const{docId,...data}=sale;store.put('salesHistory',docId,data)}
    set('products',items);exec("products.sort(compareProducts);products.forEach(p=>{if(p.kind==='bundle')p.stock=bundleStock(p)});renderPOSProducts();renderInventoryTable();renderCart()");
    set('salesHistory',sales);
  };
  for (const name of sourceFunctions) if (typeof w[name] === 'function') { instrumentable.add(name);const original=w[name];w[name]=function(...args){exercised.add(name);if(tracking.current){const ids=functionCases.get(name)||new Set();ids.add(tracking.current);functionCases.set(name,ids)}return original.apply(this,args)}; }
  Object.assign(w,store.api);set('eventRegistryStatus','ready');set('eventDataReady',true);seed(options.products||fixtures(),options.sales||[]);
  const app={dom,w,store,alerts,errors,fetches,qrs,charts,downloads,exec,set,seed,
    el:id=>w.document.getElementById(id),
    value:(id,value)=>{w.document.getElementById(id).value=String(value)},
    text:id=>{const el=w.document.getElementById(id);return el.innerText||el.textContent},
    plain:expr=>clone(exec(expr)),
    event:(el,type,props={})=>{if(typeof el==='string')el=w.document.getElementById(el);const event=new w.Event(type,{bubbles:true,cancelable:true});Object.assign(event,props);el.dispatchEvent(event);return event},
    async flush(){await new Promise(resolve=>setTimeout(resolve,10))},
    async submit(id){app.event(id,'submit');await app.flush()},
    close(){dom.window.close()}
  };
  return app;
}
function loginContext(user='', logged=false) {
  const html=fs.readFileSync(path.join(root,'login.html'),'utf8');
  const source=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('function handleLogin'));
  const storage=new Map(logged?[['isLoggedIn','true']]:[]),alerts=[],location={};
  const container={children:[],appendChild(el){this.children.push(el)}};
  const context={window:{location,innerWidth:1024,innerHeight:768},document:{getElementById:id=>id==='login-user'?{value:user}:container,createElement:()=>({style:{},remove(){const i=container.children.indexOf(this);if(i>=0)container.children.splice(i,1)}})},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},alert:m=>alerts.push(m),requestAnimationFrame(){},setInterval(){},Math};
  vm.createContext(context);vm.runInContext(source,context);return {context,storage,alerts,location,container,exec:source=>vm.runInContext(source,context)};
}
module.exports={createApp,createStore,fixtures,loginContext,root,clone,exercised,sourceFunctions,instrumentable,tracking,functionCases};
