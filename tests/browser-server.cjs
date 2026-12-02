// Local acceptance fixture. NEVER serves the production Firebase module.
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {createStore,fixtures}=require('./harness.cjs');
let html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
html=html.replace(/<script>\s*if \(sessionStorage.getItem[\s\S]*?<\/script>/,'');
html=html.replace(/<script type="module">[\s\S]*?<\/script>/,'');
html=html.replace(/const CONFIG = \{[^\n]*\};/,"const CONFIG = { GOOGLE_SHEET_WEBAPP_URL:'' };");
const bootstrap=`
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const store=(${createStore.toString()})();
for(const item of ${JSON.stringify(fixtures())}){const{docId,...data}=item;store.put('products',docId,data)}
store.put('accounts','qa',{name:'TEST ACCOUNT ONLY',promptpay:'0812345678',isDefault:true});
store.put('accounts','qb',{name:'TEST SECOND RECEIVER',promptpay:'0898765432',isDefault:false});
Object.assign(window,store.api);
window.fetch=async()=>{throw Error('External fetch blocked in test fixture')};
window.alert=message=>{document.getElementById('qa-status').textContent=message};window.confirm=()=>true;
startCloudData();
`;
html=html.replace('</body>',`<div id="qa-status" role="status" style="position:fixed;bottom:0;left:0;right:0;z-index:1000;background:#fff3bf;font:12px sans-serif;padding:5px;pointer-events:none">LOCAL TEST FIXTURE — no production data</div><script>${bootstrap}</script></body>`);
const port=Number(process.env.PORT||8775);
http.createServer((req,res)=>{if(req.url!=='/'&&req.url!=='/index.html'){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html)}).listen(port,'127.0.0.1',()=>console.log('Isolated acceptance fixture: http://127.0.0.1:'+port));
