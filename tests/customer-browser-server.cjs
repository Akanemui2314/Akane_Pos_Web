// Isolated cross-tab acceptance server. No production Firebase connection.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createStore,fixtures}=require('./harness.cjs');
const root=path.resolve(__dirname,'..'),rooms=new Map(),subscribers=new Map();
const adapter=`
const qaFetch=window.fetch.bind(window);
const displayRef=(...args)=>args.slice(1).join('/');
async function displayTransaction(_db,fn){let operations=[];await fn({get:async ref=>{const data=await(await qaFetch('/qa-room?ref='+encodeURIComponent(ref))).json();return{exists:()=>!!data,data:()=>data}},set:(ref,data)=>operations.push({ref,data,merge:false}),update:(ref,data)=>operations.push({ref,data,merge:true})});for(const op of operations)await qaFetch('/qa-room',{method:'POST',body:JSON.stringify(op)});}
function displaySnapshot(ref,options,ok,error){const es=new EventSource('/qa-events?ref='+encodeURIComponent(ref));es.onmessage=e=>{const data=JSON.parse(e.data);ok({exists:()=>!!data,data:()=>data,metadata:{fromCache:false}})};es.onerror=error;return()=>es.close();}
`;
let cashier=fs.readFileSync(root+'/index.html','utf8').replace(/<script>\s*if \(sessionStorage.getItem[\s\S]*?<\/script>/,'').replace(/<script type="module">[\s\S]*?<\/script>/,'').replace(/const CONFIG = \{[^\n]*\};/,"const CONFIG={GOOGLE_SHEET_WEBAPP_URL:''};");
const bootstrap=`const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));const store=(${createStore.toString()})();for(const item of ${JSON.stringify(fixtures())}){const{docId,...data}=item;store.put('products',docId,data)}store.put('accounts','qa',{name:'QA ONLY',promptpay:'0812345678',isDefault:true});Object.assign(window,store.api);${adapter}const originalTransaction=window.fbRunTransaction;window.fbRunTransaction=(_db,fn)=>{let isDisplay=false;return originalTransaction(_db,async tx=>fn({get:async ref=>{if(ref.startsWith('customerDisplays/')){isDisplay=true;const d=await(await qaFetch('/qa-room?ref='+encodeURIComponent(ref))).json();return{exists:()=>!!d,data:()=>d}}return tx.get(ref)},set:(ref,data)=>{if(isDisplay)window.__qaOps.push({ref,data,merge:false});else tx.set(ref,data)},update:(ref,data)=>{if(isDisplay)window.__qaOps.push({ref,data,merge:true});else tx.update(ref,data)}})).then(async result=>{for(const op of window.__qaOps.splice(0))await qaFetch('/qa-room',{method:'POST',body:JSON.stringify(op)});return result})};window.__qaOps=[];window.alert=m=>document.getElementById('qa-status').textContent=m;window.confirm=()=>true;window.fetch=async()=>{throw Error('External fetch blocked')};startCloudData();`;
cashier=cashier.replace('</body>',`<div id="qa-status" style="position:fixed;bottom:0;background:#ffc;z-index:99">ISOLATED TEST — no real orders</div><script>${bootstrap}</script></body>`);
let customer=fs.readFileSync(root+'/customer.html','utf8').replace(/import .*?;\n/g,'');
customer=customer.replace('const status=document.getElementById',`${adapter}\nconst initializeApp=x=>x,getFirestore=x=>x,doc=displayRef,onSnapshot=displaySnapshot;\nconst status=document.getElementById`);
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),ref=url.searchParams.get('ref');
 if(url.pathname==='/qa-room'){
  if(req.method==='POST'){let body='';for await(const chunk of req)body+=chunk;const op=JSON.parse(body);rooms.set(op.ref,op.merge?{...rooms.get(op.ref),...op.data}:op.data);for(const client of subscribers.get(op.ref)||[])client.write('data: '+JSON.stringify(rooms.get(op.ref))+'\n\n');}
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(rooms.get(ref)||null));return;
 }
 if(url.pathname==='/qa-events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'});const list=subscribers.get(ref)||new Set();list.add(res);subscribers.set(ref,list);res.write('data: '+JSON.stringify(rooms.get(ref)||null)+'\n\n');req.on('close',()=>list.delete(res));return;}
 const body=url.pathname==='/customer-display.js'?fs.readFileSync(root+'/customer-display.js'):url.pathname==='/customer.html'?customer:cashier;
 res.writeHead(200,{'Content-Type':url.pathname.endsWith('.js')?'application/javascript':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(body);
}).listen(8793,'127.0.0.1',()=>console.log('http://127.0.0.1:8793 — isolated customer display test'));
