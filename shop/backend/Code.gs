/* Private Google Sheets/Drive backend. Run setup() only after importing the workbook. */
const ORDER_HEADERS=['Order ID','Received at','Status','Recipient','Social account','Phone','Address','Postal code','Shipping method','Goods (THB)','Shipping (THB)','Total (THB)','Items','Customer note','Slip file ID','QR read','Email status','Tracking','Record JSON'];
const HOLD_HEADERS=['Reservation ID','State','Expires at','Record JSON'];
let requestCache_=null;
function beginRequest_(){requestCache_={sheets:{},configuration:null};}
function props_(){return PropertiesService.getScriptProperties();}
function sheet_(name){const id=props_().getProperty('SHEET_ID');if(!id)throw Error('ยังไม่ได้เชื่อมชีต');const key=id+':'+name;if(requestCache_?.sheets[key])return requestCache_.sheets[key];const s=SpreadsheetApp.openById(id).getSheetByName(name);if(!s)throw Error('ไม่พบแท็บ '+name);if(requestCache_)requestCache_.sheets[key]=s;return s;}
function configuration_(){if(requestCache_?.configuration)return requestCache_.configuration;const value=sheet_('Settings').getRange('C6').getValue(),config=ShopCore.validateSettings(JSON.parse(value));if(requestCache_)requestCache_.configuration=config;return config;}
function putConfiguration_(s){sheet_('Settings').getRange('C6').setValue(JSON.stringify(s));if(requestCache_)requestCache_.configuration=null;CacheService.getScriptCache().remove('catalog');}
function json_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function doGet(e){beginRequest_();try{const action=e?.parameter?.action||'catalog';if(action==='adminPortal')return adminPortal_();if(action!=='catalog')throw Error('ไม่รองรับคำขอนี้');return json_({ok:true,data:catalog_({withoutImages:e?.parameter?.withoutImages==='true'})});}catch(error){return json_({ok:false,error:publicError_(error)});}finally{requestCache_=null;}}
function adminPortal_(){
  // Also deployed with access MYSELF. A public deployment never treats its executing owner as the visiting user.
  const email=String(Session.getActiveUser().getEmail()||'').toLowerCase();
  if(email!=='dyzaza077@gmail.com')throw Error('กรุณาเปิดด้วยบัญชี Google ผู้ดูแลร้าน');
  const session=newAdminSession_();
  const url='https://akanemui2314.github.io/Akane_Pos_Web/shop/admin.html#session='+encodeURIComponent(session.token);
  return HtmlService.createHtmlOutput('<!doctype html><html lang="th"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><style>body{font:18px system-ui;text-align:center;background:#fff7fa;color:#6b3449;padding:60px 20px}a{display:inline-block;padding:16px 28px;border-radius:14px;background:#b2375b;color:#fff;text-decoration:none}</style><h1>หลังร้าน Akanezz2314</h1><p>เข้าสู่ระบบด้วยบัญชีผู้ดูแลแล้ว</p><a target="_top" href="'+url+'">เปิด Dashboard ออร์เดอร์</a></html>').setTitle('เข้าสู่หลังร้าน Akanezz2314');
}
function doPost(e){
  beginRequest_();const lock=LockService.getScriptLock();
  try{
    const text=e?.postData?.contents||'';if(text.length>4500000)throw Error('ไฟล์ใหญ่เกินกำหนด');
    const input=JSON.parse(text),readOnly=['trackOrder','adminSlip','adminList','adminDetail'].includes(input.action);if(!readOnly&&!lock.tryLock(20000))throw Error('กำลังมีคำสั่งซื้อ กรุณาลองอีกครั้ง');
    let data;switch(input.action){
      case 'reserve':data=reserve_(input);break;
      case 'submit':data=submit_(input);break;
      case 'cancelReservation':data=cancelReservation_(input);break;
      case 'login':data=login_(input);break;
      case 'googleLogin':data=googleLogin_(input);break;
      case 'resumeAdmin':data=resumeAdmin_(input);break;
      case 'revokeAdmin':data=revokeAdmin_(input);break;
      case 'trackOrder':data=trackOrder_(input);break;
      case 'adminSlip':authorize_(input);data=slip_(input.id);break;
      case 'adminReceipt':authorize_(input);data=resendCustomerReceipt_(input);break;
      case 'adminList':authorize_(input);data=adminList_(input);break;
      case 'adminDetail':authorize_(input);data=detail_(input.id);break;
      case 'adminStatus':authorize_(input);data=orderStatus_(input);break;
      case 'adminEdit':authorize_(input);data=editOrder_(input);break;
      case 'adminArchive':authorize_(input);data=archiveOrder_(input);break;
      case 'adminRestoreOrder':authorize_(input);data=restoreOrder_(input);break;
      case 'adminTestOrder':authorize_(input);data=markTestOrder_(input);break;
      case 'adminClearTestOrder':authorize_(input);data=clearTestOrder_(input);break;
      case 'adminInventory':authorize_(input);data=initializeOnlineInventory_();break;
      case 'adminSettings':authorize_(input);data=saveSettings_(input);break;
      default:throw Error('ไม่รองรับคำขอนี้');
    }return json_({ok:true,data});
  }catch(error){return json_({ok:false,error:publicError_(error),code:error.code||''});}finally{if(lock.hasLock())lock.releaseLock();requestCache_=null;}
}
function publicError_(e){if(e.code)return e.message;console.error(String(e));return /^กรุณา|^ไม่|^ยัง|^หมด|^ข้อมูล|^สินค้า|^รอบ|^กำลัง|^ไฟล์|^การ|^บัญชี|^รหัส/.test(e.message||'')?e.message:'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง ข้อมูลที่กรอกยังอยู่';}
function hash_(text){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(text)).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');}
function random_(){return Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');}
function same_(a,b){a=String(a);b=String(b);let diff=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return diff===0;}
function login_(input){
  const cache=CacheService.getScriptCache(),key='loginFailures',attempts=Number(cache.get(key)||0);
  if(attempts>=10)throw Error('กรุณารอ 5 นาทีก่อนลองใหม่');
  const secret=props_().getProperty('ADMIN_KEY');if(!secret||!same_(hash_(input.key||''),hash_(secret))){cache.put(key,String(attempts+1),300);throw Error('รหัสผู้ดูแลไม่ถูกต้อง');}
  cache.remove(key);return newAdminSession_();
}
function googleLogin_(input){
  const idToken=String(input.idToken||''),audience=props_().getProperty('GOOGLE_IDENTITY_AUDIENCE');
  if(!audience||idToken.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(idToken))throw Error('กรุณาเข้าสู่ระบบด้วยบัญชี Google ผู้ดูแล');
  // Google verifies the token signature; never accept claims decoded by the browser.
  const response=UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(idToken),{method:'get',muteHttpExceptions:true});
  if(response.getResponseCode()!==200)throw Error('กรุณายืนยันบัญชี Google อีกครั้ง');
  let claims;try{claims=JSON.parse(response.getContentText());}catch(_){throw Error('กรุณายืนยันบัญชี Google อีกครั้ง');}
  const now=Date.now()/1000,email=String(claims.email||'').trim().toLowerCase();
  if(claims.aud!==audience||!['accounts.google.com','https://accounts.google.com'].includes(claims.iss)||!Number.isFinite(Number(claims.exp))||Number(claims.exp)<=now||!Number.isFinite(Number(claims.iat))||Number(claims.iat)>now+60||!claims.sub||![true,'true'].includes(claims.email_verified)||!['dyzaza077@gmail.com','tkparisa@gmail.com'].includes(email))throw Error('บัญชี Google นี้ไม่มีสิทธิ์เข้าหลังร้าน');
  return rememberAdmin_(email);
}
function newAdminSession_(deviceId){const expires=Date.now()+8*3600000,nonce=random_(),body=expires+'.'+nonce+(deviceId?'.'+deviceId:'');return {token:body+'.'+hmac_(body),expires};}
function hmac_(text){return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text,props_().getProperty('ADMIN_KEY'))).replace(/=+$/,'');}
function authError_(){const e=Error('กรุณาเข้าสู่ระบบผู้ดูแลอีกครั้ง');e.code='AUTH';throw e;}
function allowedAdmin_(email){return ['dyzaza077@gmail.com','tkparisa@gmail.com'].includes(String(email||'').trim().toLowerCase());}
function authorize_(input){
  const parts=String(input.token||'').split('.'),signature=parts.pop(),body=parts.join('.');
  if(![2,3].includes(parts.length)||!/^\d{13}$/.test(parts[0])||!/^[a-f0-9]{64}$/.test(parts[1])||!/^[A-Za-z0-9_-]{43}$/.test(signature)||!Number.isFinite(Number(parts[0]))||Number(parts[0])<=Date.now()||!same_(hmac_(body),signature))authError_();
  if(parts.length===3){if(!/^[a-f0-9]{64}$/.test(parts[2]))authError_();const device=get_('adminDevices/'+parts[2]);if(!device||device.revokedAt||!allowedAdmin_(device.email))authError_();}
}
function rememberAdmin_(email){
  if(!allowedAdmin_(email))authError_();
  const id=random_(),secret=random_();transaction_(['adminDevices/'+id],tx=>{if(tx.get('adminDevices/'+id))throw Error('กรุณาลองเข้าสู่ระบบอีกครั้ง');tx.set('adminDevices/'+id,{email,secretHash:hash_(secret),createdAt:Date.now(),lastUsedAt:Date.now(),revokedAt:null});});
  return {...newAdminSession_(id),device:id+'.'+secret};
}
function deviceCredential_(input,allowRevoked){
  const parts=String(input.device||'').split('.');if(parts.length!==2||!parts.every(p=>/^[a-f0-9]{64}$/.test(p)))authError_();
  const path='adminDevices/'+parts[0],device=get_(path);if(!device||(!allowRevoked&&device.revokedAt)||!allowedAdmin_(device.email)||!same_(device.secretHash,hash_(parts[1])))authError_();return {id:parts[0],path,device};
}
function resumeAdmin_(input){const d=deviceCredential_(input);if(Date.now()-(d.device.lastUsedAt||0)>3600000)transaction_([d.path],tx=>tx.update(d.path,{lastUsedAt:Date.now()}));return newAdminSession_(d.id);}
function revokeAdmin_(input){const d=deviceCredential_(input,true);if(!d.device.revokedAt)transaction_([d.path],tx=>tx.update(d.path,{revokedAt:Date.now()}));return {revoked:true};}

// Firestore uses the executing owner's OAuth token. No service credentials in the browser.
function database_(){const id=props_().getProperty('FIREBASE_PROJECT')||'akane-pos-project';return 'projects/'+id+'/databases/(default)';}
function documentName_(path){if(!/^[\w/-]+$/.test(path))throw Error('ข้อมูลตำแหน่งไม่ถูกต้อง');return database_()+'/documents/'+path;}
function rest_(path,body,method){
  const response=UrlFetchApp.fetch('https://firestore.googleapis.com/v1/'+path,{method:method||'post',headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},contentType:'application/json',...(body===undefined?{}:{payload:JSON.stringify(body)}),muteHttpExceptions:true});
  const code=response.getResponseCode(),text=response.getContentText();if(code===404)return null;
  if(code>=300){const e=Error('Firestore '+code);e.retry=code===409||code===503;console.error(text.slice(0,500));throw e;}return text?JSON.parse(text):{};
}
function decode_(v){if('stringValue'in v)return v.stringValue;if('integerValue'in v)return Number(v.integerValue);if('doubleValue'in v)return v.doubleValue;if('booleanValue'in v)return v.booleanValue;if('nullValue'in v)return null;if(v.arrayValue)return (v.arrayValue.values||[]).map(decode_);if(v.mapValue)return fields_(v.mapValue.fields||{});return v.timestampValue||null;}
function fields_(fields){const data={};Object.keys(fields||{}).forEach(k=>data[k]=decode_(fields[k]));return data;}
function encode_(v){if(v===null)return {nullValue:null};if(Array.isArray(v))return {arrayValue:{values:v.map(encode_)}};if(typeof v==='object')return {mapValue:{fields:encodeFields_(v)}};if(typeof v==='boolean')return {booleanValue:v};if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};return {stringValue:String(v)};}
function encodeFields_(data){const f={};Object.keys(data).forEach(k=>{if(data[k]!==undefined)f[k]=encode_(data[k]);});return f;}
function get_(path){const d=rest_(documentName_(path),undefined,'get');return d?fields_(d.fields):null;}
function list_(path){let token='',all=[];do{const d=rest_(documentName_(path)+'?pageSize=300'+(token?'&pageToken='+encodeURIComponent(token):''),undefined,'get')||{};all=all.concat((d.documents||[]).map(x=>Object.assign({docId:x.name.split('/').pop()},fields_(x.fields))));token=d.nextPageToken||'';}while(token);return all;}
function transaction_(paths,callback){
  for(let attempt=0;attempt<4;attempt++){
    const tx=rest_(database_()+'/documents:beginTransaction',{}).transaction;
    try{
      const rows=rest_(database_()+'/documents:batchGet',{documents:paths.map(documentName_),transaction:tx});const docs={};
      (Array.isArray(rows)?rows:[rows]).forEach(r=>{const name=(r.found?.name||r.missing);docs[name.slice((database_()+'/documents/').length)]=r.found?fields_(r.found.fields):null;});
      const writes=[],api={get:path=>docs[path],delete:path=>writes.push({delete:documentName_(path)}),set:(path,data)=>writes.push({update:{name:documentName_(path),fields:encodeFields_(data)}}),update:(path,data)=>writes.push({update:{name:documentName_(path),fields:encodeFields_(data)},updateMask:{fieldPaths:Object.keys(data)},currentDocument:{exists:true}})};
      const result=callback(api);rest_(database_()+'/documents:commit',{transaction:tx,writes});return result;
    }catch(e){try{rest_(database_()+'/documents:rollback',{transaction:tx});}catch(_){}if(!e.retry||attempt===3)throw e;Utilities.sleep(80*(attempt+1));}
  }
}
function posSource_(config){
  const state=get_('posState/current')||{},id=config.sourceEventId||state.activeEventId||'legacy',record=get_('posEvents/'+id)||{status:'active',name:'CA12'};
  const revision=record.inventorySnapshot||'',path=revision?'posEvents/'+id+'/inventorySnapshots/'+revision+'/products':id==='legacy'?'products':'posEvents/'+id+'/products';
  return {id,revision,path,name:record.name,editable:(state.activeEventId||'legacy')===id&&!state.transitionId&&record.status==='active',products:list_(path)};
}
function inventoryMeta_(id){if(requestCache_){requestCache_.inventoryMeta=requestCache_.inventoryMeta||{};if(Object.hasOwn(requestCache_.inventoryMeta,id))return requestCache_.inventoryMeta[id];}const meta=get_('onlineInventories/'+id);if(requestCache_)requestCache_.inventoryMeta[id]=meta;return meta;}
function posStockPath_(id,revision){return revision?'posEvents/'+id+'/inventorySnapshots/'+revision+'/products':id==='legacy'?'products':'posEvents/'+id+'/products';}
function sharedSource_(inventoryId,meta){const pinned=meta.sharedSource;if(!pinned||pinned.path!==posStockPath_(pinned.id,pinned.revision||''))throw Error('ข้อมูลสต็อกร่วมไม่ครบ กรุณาตรวจหลังบ้าน');return {id:pinned.id,revision:pinned.revision||'',path:pinned.path,scope:'online',inventoryId,sharedStock:true};}
function resolveStockRecord_(record){
  const previous=record.source;if(previous?.scope!=='online'||!previous.inventoryId)return record;const meta=inventoryMeta_(previous.inventoryId);if(meta?.stockMode!=='shared')return record;
  const next=sharedSource_(previous.inventoryId,meta);if(previous.id!==next.id||(previous.revision||'')!==next.revision||(previous.path!=='onlineInventories/'+previous.inventoryId+'/products'&&previous.path!==next.path))throw Error('ต้นทางสต็อกออร์เดอร์เปลี่ยน กรุณาตรวจหลังบ้าน');
  if(!previous.sharedStock){record.preSharedSource=record.preSharedSource||previous;record.sharedStockMigrationId=meta.sharedCutover.id;}record.source=next;return record;
}
function source_(config){
  const inventoryId=props_().getProperty('ONLINE_INVENTORY_ID');
  if(!inventoryId){const pos=posSource_(config);return Object.assign(pos,{editable:false,needsInitialization:true,sharedStock:false});}
  const meta=inventoryMeta_(inventoryId);if(!meta)throw Error('ไม่พบสต็อกออนไลน์ กรุณาตรวจหลังบ้าน');
  if(meta.stockMode==='shared'){const source=sharedSource_(inventoryId,meta),state=get_('posState/current')||{},event=get_('posEvents/'+source.id);return {...source,name:meta.name,editable:meta.status==='active'&&(source.id==='legacy'||!!event)&&(state.activeEventId||'legacy')===source.id&&!state.transitionId&&(event?.status||'active')==='active'&&(event?.inventorySnapshot||'')===source.revision,products:list_(source.path)};}
  return {id:meta.eventId,revision:meta.revision||'',inventoryId,scope:'online',sharedStock:false,path:'onlineInventories/'+inventoryId+'/products',name:meta.name,editable:meta.status==='active',products:list_('onlineInventories/'+inventoryId+'/products')};
}
function initializeOnlineInventory_(){
  const existing=props_().getProperty('ONLINE_INVENTORY_ID');if(existing)return {initialized:true,inventoryId:existing};
  if(activeReservations_().length)throw Error('ยังมีตะกร้าจองอยู่ กรุณารอให้หมดเวลาหรือยกเลิกก่อนแยกสต็อก');
  // Snapshot once. POS inventory and sales are never written by this operation.
  const source=posSource_(configuration_());if(!source.editable)throw Error('กรุณาเลือกงานปัจจุบันเพื่อนำเข้าสินค้า');
  if(source.products.length>450)throw Error('สินค้ามากเกินการนำเข้าครั้งเดียว กรุณาติดต่อผู้ดูแลระบบ');
  const pendingId=props_().getProperty('ONLINE_INVENTORY_PENDING');if(pendingId){const prior=get_('onlineInventories/'+pendingId);if(prior&&(prior.eventId!==source.id||prior.revision!==source.revision))throw Error('งานต้นทางเปลี่ยนระหว่างแยกสต็อก กรุณาติดต่อผู้ดูแล');}
  const id=pendingId||random_();props_().setProperty('ONLINE_INVENTORY_PENDING',id);
  const target='onlineInventories/'+id;
  transaction_(['posState/current','posEvents/'+source.id,target,...source.products.map(p=>source.path+'/'+p.docId)],tx=>{
    assertSource_(tx,source);if(tx.get(target))return;
    source.products.forEach(p=>{const current=tx.get(source.path+'/'+p.docId);if(!current)throw Error('สินค้าต้นทางเปลี่ยน กรุณาลองใหม่');tx.set(target+'/products/'+p.docId,current);});
    tx.set(target,{status:'active',eventId:source.id,revision:source.revision,name:source.name+' / รอบเก็บตกออนไลน์',createdAt:Date.now()});
  });migrateOnlineOrders_(id,source);props_().setProperty('ONLINE_INVENTORY_ID',id);CacheService.getScriptCache().remove('catalog');return {initialized:true,inventoryId:id};
}
function reservationRecords_(){const s=sheet_('Reservations'),last=s.getLastRow();return last<6?[]:s.getRange(6,5,last-5,1).getValues().map(r=>r[0]).filter(Boolean).map(JSON.parse);}
function sharedStockPlan_(){
  const inventoryId=props_().getProperty('ONLINE_INVENTORY_ID');if(!inventoryId)throw Error('ไม่พบชุดสต็อกออนไลน์เดิม');const meta=get_('onlineInventories/'+inventoryId);if(!meta)throw Error('ไม่พบชุดสต็อกออนไลน์เดิม');
  if(meta.stockMode==='shared')return {inventoryId,alreadyShared:true,meta};
  const target=posSource_(configuration_());if(!target.editable||meta.status!=='active'||meta.eventId!==target.id||(meta.revision||'')!==target.revision)throw Error('งานหรือชุดสต็อก POS ไม่ตรงกับออนไลน์ กรุณาตรวจต้นทางก่อนรวมสต็อก');
  const allOrders=orders_(),holds=reservationRecords_(),markers=list_('onlineReservations'),markerMap=new Map(markers.map(m=>[m.docId,m])),orderMap=new Map(allOrders.map(o=>[o.id,o])),holdMap=new Map(holds.map(h=>[h.id,h]));
  if(orderMap.size!==allOrders.length||holdMap.size!==holds.length)throw Error('พบประวัติรหัสซ้ำ กรุณาตรวจข้อมูลก่อนรวมสต็อก');
  const matching=r=>r.source?.scope==='online'&&r.source.inventoryId===inventoryId;
  for(const r of [...allOrders,...holds].filter(matching))if(r.source.id!==target.id||(r.source.revision||'')!==target.revision||r.source.path!=='onlineInventories/'+inventoryId+'/products'||!r.stock||typeof r.stock!=='object'||Array.isArray(r.stock))throw Error('ต้นทางหรือข้อมูลสต็อกประวัติเดิมไม่ตรง กรุณาตรวจหลังบ้าน');
  for(const o of allOrders)if(o.status!=='cancelled'&&!matching(o))throw Error('มีออร์เดอร์ค้างอยู่คนละชุดสต็อก กรุณาตรวจหลังบ้าน');
  const records=new Map(),stock={};
  const add=(r,kind)=>{if(!matching(r)||r.source.path!=='onlineInventories/'+inventoryId+'/products'||r.source.id!==target.id||(r.source.revision||'')!==target.revision)throw Error('มีรายการค้างต้นทางไม่ตรงกับ POS กรุณาตรวจหลังบ้าน');records.set(r.id,{id:r.id,kind,stock:r.stock});for(const [id,qty] of Object.entries(r.stock||{})){if(!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger((stock[id]||0)+qty))throw Error('จำนวนสต็อกค้างไม่ถูกต้อง');stock[id]=(stock[id]||0)+qty;}};
  for(const o of allOrders.filter(matching)){
    const marker=markerMap.get(o.id),h=holdMap.get(o.id);if(!marker||!h)throw Error('ข้อมูลจองของออร์เดอร์ไม่ครบ กรุณาตรวจหลังบ้าน');
    if(o.status==='cancelled'){if(marker.state!=='cancelled')throw Error('มีการกู้คืนหรือยกเลิกที่ยังบันทึกไม่ครบ กรุณาทำให้เสร็จก่อนรวมสต็อก');continue;}
    if(!['held','submitted'].includes(marker.state))throw Error('มีการยกเลิกที่ยังบันทึกไม่ครบ กรุณาทำให้เสร็จก่อนรวมสต็อก');
    if(JSON.stringify(Object.entries(o.stock||{}).sort())!==JSON.stringify(Object.entries(h.stock||{}).sort()))throw Error('จำนวนสต็อกออร์เดอร์ไม่ตรงกับการจอง');add(o,'order');
  }
  for(const h of holds){if(orderMap.has(h.id)||!['preparing','held','submitted'].includes(h.state))continue;const marker=markerMap.get(h.id);if(h.state==='preparing'&&!marker)continue;if(h.state==='submitted'||marker?.state!=='held')throw Error('มีรายการจองที่ยังบันทึกไม่ครบ กรุณาตรวจหลังบ้าน');add(h,'hold');}
  for(const marker of markers)if(marker.eventId===target.id&&['held','submitted'].includes(marker.state)&&!holdMap.has(marker.docId))throw Error('พบรายการจองที่ไม่มีประวัติในชีต กรุณาตรวจหลังบ้าน');
  const paths=[...new Set(['onlineInventories/'+inventoryId,'posState/current','posEvents/'+target.id,...Object.keys(stock).map(id=>target.path+'/'+id),...records.keys()].map(p=>records.has(p)?'onlineReservations/'+p:p))];
  if(paths.length>450)throw Error('รายการค้างมากเกินการย้ายในครั้งเดียว กรุณาติดต่อผู้ดูแลก่อนรวมสต็อก');
  return {inventoryId,meta,target,records,stock,paths};
}
function inspectSharedStockPlan_(){const plan=sharedStockPlan_();if(plan.alreadyShared)return {alreadyShared:true,inventoryId:plan.inventoryId};const products=new Map(plan.target.products.map(p=>[p.docId,p])),shortages=[];for(const [id,qty] of Object.entries(plan.stock)){const p=products.get(id);if(!p||!Number.isSafeInteger(p.stock)||p.stock<qty)shortages.push({productId:id,required:qty,available:p?.stock??null});}return {alreadyShared:false,inventoryId:plan.inventoryId,eventId:plan.target.id,revision:plan.target.revision,outstandingOrders:[...plan.records.values()].filter(r=>r.kind==='order').length,outstandingHolds:[...plan.records.values()].filter(r=>r.kind==='hold').length,productTypes:Object.keys(plan.stock).length,reservedUnits:Object.values(plan.stock).reduce((a,b)=>a+b,0),shortages};}
function bindSharedStockRecords_(inventoryId){
  if(requestCache_)requestCache_.inventoryMeta={};const meta=inventoryMeta_(inventoryId);if(meta?.stockMode!=='shared')throw Error('ยังไม่ได้รวมสต็อก');
  for(const o of orders_().filter(o=>o.source?.scope==='online'&&o.source.inventoryId===inventoryId)){if(!o.source.sharedStock){resolveStockRecord_(o);writeOrder_(o);}}
  for(const h of reservationRecords_().filter(h=>h.source?.scope==='online'&&h.source.inventoryId===inventoryId)){if(!h.source.sharedStock){resolveStockRecord_(h);saveHold_(h);}}
}
function shareOnlineStock_(){
  const plan=sharedStockPlan_();if(!plan.alreadyShared){
    const id=random_(),at=Date.now();transaction_(plan.paths,tx=>{
      const meta=tx.get('onlineInventories/'+plan.inventoryId);if(meta?.stockMode==='shared')return;if(meta?.status!=='active'||meta.eventId!==plan.meta.eventId||(meta.revision||'')!==(plan.meta.revision||''))throw Error('สต็อกออนไลน์เปลี่ยนระหว่างรวม กรุณาตรวจใหม่');
      assertSource_(tx,plan.target);const updates=[];
      for(const [productId,qty] of Object.entries(plan.stock)){const product=tx.get(plan.target.path+'/'+productId);if(!product||!Number.isSafeInteger(product.stock)||product.stock<qty)throw Error('สต็อก POS มีไม่พอสำหรับออร์เดอร์หรือรายการจองออนไลน์เดิม');updates.push({id:productId,stock:product.stock-qty});}
      for(const record of plan.records.values()){const marker=tx.get('onlineReservations/'+record.id);if(!marker||!['held','submitted'].includes(marker.state))throw Error('สถานะรายการจองเปลี่ยนระหว่างรวมสต็อก');}
      updates.forEach(p=>tx.update(plan.target.path+'/'+p.id,{stock:p.stock}));
      tx.update('onlineInventories/'+plan.inventoryId,{stockMode:'shared',sharedSource:{id:plan.target.id,revision:plan.target.revision,path:plan.target.path},sharedCutover:{id,at,orderCount:[...plan.records.values()].filter(r=>r.kind==='order').length,holdCount:[...plan.records.values()].filter(r=>r.kind==='hold').length,reservedStock:plan.stock}});
    });
  }
  props_().setProperty('SHARED_STOCK_ENABLED','true');CacheService.getScriptCache().remove('catalog');bindSharedStockRecords_(plan.inventoryId);return {sharedStock:true,inventoryId:plan.inventoryId,ordersPreserved:orders_().length};
}
function migrateOnlineOrders_(inventoryId,source){
  const target={id:source.id,revision:source.revision,path:'onlineInventories/'+inventoryId+'/products',scope:'online',inventoryId};
  for(const o of orders_().filter(o=>o.status!=='cancelled'&&o.source.scope!=='online')){
    if(o.source.id!==source.id||o.source.path!==source.path)throw Error('ออร์เดอร์ออนไลน์เดิมอยู่คนละชุดสต็อก กรุณาตรวจออร์เดอร์ก่อนแยกระบบ');
    const salePath=salesPath_(o)+'/ONLINE-'+o.id,newSalePath=salesPath_({source:target})+'/ONLINE-'+o.id;
    transaction_([...sourcePaths_(o),salePath,newSalePath],tx=>{
      const marker=tx.get('onlineReservations/'+o.id);if(!marker)throw Error('ไม่พบการจองของออร์เดอร์เดิม');
      if(marker.migratedTo===inventoryId)return;
      if(marker.state==='cancelled'||marker.state==='expired')throw Error('ออร์เดอร์เดิมกำลังยกเลิก กรุณาจัดการให้เสร็จก่อน');
      assertSource_(tx,o.source);
      Object.entries(o.stock).forEach(([id,qty])=>{const product=tx.get(o.source.path+'/'+id);if(!product||!Number.isSafeInteger(product.stock)||!Number.isSafeInteger(product.stock+qty))throw Error('สต็อกเดิมเปลี่ยน กรุณาตรวจออร์เดอร์');tx.update(o.source.path+'/'+id,{stock:product.stock+qty});});
      const sale=tx.get(salePath);if(sale){tx.set(newSalePath,{...sale,channel:'online',migratedAt:Date.now()});tx.delete(salePath);}
      tx.update('onlineReservations/'+o.id,{migratedTo:inventoryId,originalSource:o.source});
    });
    o.originalSource=o.source;o.source=target;o.migratedAt=Date.now();writeOrder_(o);
    const h=findRow_('Reservations',o.id)?.data;if(h){h.source=target;saveHold_(h);}
  }
  for(const o of orders_().filter(o=>o.source.inventoryId===inventoryId&&o.migratedAt)){const h=findRow_('Reservations',o.id)?.data;if(h&&h.source.inventoryId!==inventoryId){h.source=target;saveHold_(h);}}
}
function sourceMetaPaths_(source){return source.scope==='online'?['onlineInventories/'+source.inventoryId,...(source.sharedStock?['posState/current','posEvents/'+source.id]:[])]:['posState/current','posEvents/'+source.id];}
function assertSource_(tx,source){
  if(source.scope==='online'){
    const inventory=tx.get('onlineInventories/'+source.inventoryId);if(inventory?.status!=='active')throw Error('สต็อกออนไลน์ไม่พร้อม กรุณาติดต่อผู้ขาย');
    if(inventory.stockMode!=='shared'){if(source.sharedStock)throw Error('ต้นทางสต็อกร่วมเปลี่ยน กรุณาตรวจหลังบ้าน');return;}
    const pinned=sharedSource_(source.inventoryId,inventory);if(!source.sharedStock||source.id!==pinned.id||source.revision!==pinned.revision||source.path!==pinned.path)throw Error('ต้นทางสต็อกออนไลน์เปลี่ยน กรุณาลองใหม่');
  }
  const state=tx.get('posState/current')||{},meta=tx.get('posEvents/'+source.id);if((state.activeEventId||'legacy')!==source.id||state.transitionId||(meta&&meta.status!=='active')||(source.sharedStock&&source.id!=='legacy'&&!meta)||(meta?.inventorySnapshot||'')!==source.revision)throw Error('รายการสต็อกเปลี่ยนแล้ว กรุณาติดต่อผู้ขาย');
}
function sourcePaths_(h){return [...sourceMetaPaths_(h.source),...Object.keys(h.stock).map(id=>h.source.path+'/'+id),'onlineReservations/'+h.id];}
function salesPath_(o){return o.source.scope==='online'?'onlineInventories/'+o.source.inventoryId+'/salesHistory':o.source.id==='legacy'?'salesHistory':'posEvents/'+o.source.id+'/salesHistory';}
function account_(){const s=props_().getProperty('ACCOUNT_ID');const all=list_('accounts');const a=all.find(x=>x.docId===s);if(!a||!/^0\d{9}$/.test(String(a.promptpay).replace(/[ -]/g,'')))throw Error('บัญชีรับเงินยังไม่พร้อม');return a;}
// This descriptor exposes only the already-public product collection, never order/inventory keys.
function publicStockSource_(config,source){
  if(!config?.enabled||!source?.sharedStock||!source.editable)return null;
  const projectId=props_().getProperty('FIREBASE_PROJECT')||'akane-pos-project',eventId=String(source.id||''),revision=String(source.revision||'');
  if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)||!/^[A-Za-z0-9_-]{1,128}$/.test(eventId)||(revision&&!/^[A-Za-z0-9_-]{1,128}$/.test(revision))||source.path!==posStockPath_(eventId,revision))return null;
  return {projectId,path:source.path,eventId,revision};
}
function currentPublicStockSource_(config){
  if(!config.enabled)return null;const id=props_().getProperty('ONLINE_INVENTORY_ID');if(!id)return null;const meta=inventoryMeta_(id);if(meta?.stockMode!=='shared'||meta.status!=='active')return null;
  let source;try{source=sharedSource_(id,meta);}catch(_){return null;}const state=get_('posState/current')||{},event=get_('posEvents/'+source.id);
  source.editable=(source.id==='legacy'||!!event)&&(state.activeEventId||'legacy')===source.id&&!state.transitionId&&(event?.status||'active')==='active'&&(event?.inventorySnapshot||'')===source.revision;
  return publicStockSource_(config,source);
}
function catalog_(options){
  const cache=CacheService.getScriptCache(),cached=cache.get('catalog');if(cached){const result=JSON.parse(cached);if(result.sharedStock){const config=configuration_(),stockSource=currentPublicStockSource_(config);if(stockSource&&JSON.stringify(stockSource)!==JSON.stringify(result.stockSource)){cache.remove('catalog');return catalog_(options);}return publicCatalog_({...result,stockSource,settings:{...result.settings,enabled:result.settings.enabled&&!!stockSource}},options);}return publicCatalog_({...result,stockSource:null},options);}
  const s=configuration_(),source=source_(s);const publicSettings=Object.assign({},s,{enabled:s.enabled&&source.editable});
  const products=source.products.filter(p=>!ShopCore.productRule(p,s).hidden).map(p=>({docId:p.docId,name:p.name,price:p.price,stock:p.stock,category:p.category,person:p.person,image:p.image,imageVersion:hash_(p.image||''),kind:p.kind||'single',components:p.components||[],sortOrder:p.sortOrder||0}));
  // Undefined values are removed by JSON.stringify. Never return private Sheet or Drive data.
  const result={settings:publicSettings,products,eventName:source.name,sharedStock:source.sharedStock===true,stockSource:publicStockSource_(publicSettings,source),serverNow:Date.now()};const text=JSON.stringify(result);if(text.length<95000)cache.put('catalog',text,5);return publicCatalog_(result,options);
}
function publicCatalog_(result,options){
  const withoutImages=options?.withoutImages===true;return {...result,serverNow:Date.now(),imagesIncluded:!withoutImages,products:result.products.map(p=>{if(!withoutImages)return p;const {image,...rest}=p;return rest;})};
}
function findRow_(name,id){const s=sheet_(name),last=s.getLastRow();if(last<6)return null;const rows=s.getRange(6,name==='Orders'?20:5,last-5,1).getValues();for(let i=0;i<rows.length;i++){if(!rows[i][0])continue;const data=JSON.parse(rows[i][0]);if(data.id===id)return {sheet:s,row:i+6,data};}return null;}

function saveHold_(h){const s=sheet_('Reservations'),r=findRow_('Reservations',h.id),values=[h.id,h.state,new Date(h.expiresAt),JSON.stringify(h)];s.getRange(r?r.row:Math.max(6,s.getLastRow()+1),2,1,4).setValues([values]);SpreadsheetApp.flush();return h;}
function ownedHold_(input){const r=findRow_('Reservations',input.id);if(!r||!same_(r.data.tokenHash,hash_(input.reservationToken||'')))throw Error('ไม่พบการจอง กรุณากลับไปตรวจตะกร้า');return resolveStockRecord_(r.data);}
function publicHold_(h){return {id:h.id,state:h.state,items:h.items,goodsCents:h.goodsCents,shippingCents:h.shippingCents,totalCents:h.totalCents,shipping:h.shipping,expiresAt:h.expiresAt,serverNow:Date.now(),receiver:h.receiver,qrPayload:h.qrPayload};}
function reserve_(input){
  if(!/^[a-f0-9]{32}$/.test(input.id||'')||!/^[a-f0-9]{64}$/.test(input.reservationToken||''))throw Error('ข้อมูลการจองไม่ถูกต้อง');
  const previous=findRow_('Reservations',input.id);if(previous){const h=ownedHold_(input);if(['held','preparing'].includes(h.state))return finishReservation_(h);if(h.state==='submitted')return {submitted:true,id:h.id,orderNumber:findRow_('Orders',h.id)?.data.orderNumber||h.id};throw Error('หมดเวลาจองแล้ว กรุณาเริ่มใหม่');}
  const s=configuration_(),source=source_(s);if(!source.editable)throw Error('รายการสต็อกเปลี่ยนแล้ว กรุณาติดต่อผู้ขาย');
  const account=account_(),q=ShopCore.quote(input.lines,source.products,s,input.shipping,Date.now());
  const h=Object.assign(q,{id:input.id,tokenHash:hash_(input.reservationToken),state:'preparing',createdAt:Date.now(),source:{id:source.id,revision:source.revision,path:source.path,...(source.scope==='online'?{scope:'online',inventoryId:source.inventoryId,...(source.sharedStock?{sharedStock:true}:{})}:{})},receiver:account.name,qrPayload:ShopCore.promptpay(account.promptpay,q.totalCents,input.id.toUpperCase())});
  saveHold_(h);return finishReservation_(h);
}
function finishReservation_(h){
  resolveStockRecord_(h);
  if(h.expiresAt<=Date.now()){release_(h,'expired');throw Error('หมดเวลาจองแล้ว กรุณาเริ่มใหม่');}
  if(h.state==='held')return publicHold_(h);
  const s=configuration_();const listed=list_(h.source.path);const paths=[...sourceMetaPaths_(h.source),'onlineReservations/'+h.id,...listed.map(p=>h.source.path+'/'+p.docId)];
  transaction_(paths,tx=>{
    assertSource_(tx,h.source);const marker=tx.get('onlineReservations/'+h.id);if(marker){if(marker.state!=='held')throw Error('หมดเวลาจองแล้ว กรุณาเริ่มใหม่');return;}
    const products=listed.map(p=>Object.assign({docId:p.docId},tx.get(h.source.path+'/'+p.docId)||{}));
    const q=ShopCore.quote(h.items.map(i=>({docId:i.docId,qty:i.qty})),products,s,h.shipping,Date.now());
    if(q.totalCents!==h.totalCents||JSON.stringify(q.stock)!==JSON.stringify(h.stock))throw Error('ข้อมูลสินค้าหรือราคาเปลี่ยน กรุณาตรวจตะกร้าใหม่');
    Object.entries(h.stock).forEach(([id,qty])=>tx.update(h.source.path+'/'+id,{stock:tx.get(h.source.path+'/'+id).stock-qty}));
    tx.set('onlineReservations/'+h.id,{state:'held',eventId:h.source.id,expiresAt:h.expiresAt});
  });h.state='held';saveHold_(h);CacheService.getScriptCache().remove('catalog');return publicHold_(h);
}
function release_(h,state){
  resolveStockRecord_(h);
  if(['expired','cancelled'].includes(h.state))return;
  if(findRow_('Orders',h.id)&&state!=='cancelled-order'){h.state='submitted';saveHold_(h);return;}
  transaction_(sourcePaths_(h),tx=>{const marker=tx.get('onlineReservations/'+h.id);if(!marker)return;if(['expired','cancelled'].includes(marker.state))return;assertSource_(tx,h.source);
    Object.entries(h.stock).forEach(([id,qty])=>{const p=tx.get(h.source.path+'/'+id);if(!p||!Number.isSafeInteger(p.stock))throw Error('สินค้าต้นทางเปลี่ยนแล้ว ต้องตรวจสต็อกกับผู้ขาย');tx.update(h.source.path+'/'+id,{stock:p.stock+qty});});
    tx.update('onlineReservations/'+h.id,{state:state==='expired'?'expired':'cancelled'});
  });h.state=state==='expired'?'expired':'cancelled';saveHold_(h);CacheService.getScriptCache().remove('catalog');
}
function cancelReservation_(input){const h=ownedHold_(input);if(findRow_('Orders',h.id))throw Error('การสั่งซื้อนี้ส่งแล้ว กรุณาติดต่อผู้ขาย');release_(h,'cancelled');return {cancelled:true};}
function validateSlip_(slip){
  if(!slip||typeof slip.base64!=='string'||slip.base64.length>4000000||!['image/jpeg','image/png'].includes(slip.mime)||typeof slip.qrText!=='string'||slip.qrText.trim().length<8||slip.qrText.length>4096)throw Error('กรุณาแนบรูปสลิปที่อ่าน QR สำเร็จ');
  ShopCore.parseBankSlipQr(slip.qrText);
  const bytes=Utilities.base64Decode(slip.base64);const b=bytes.map(x=>(x+256)%256);if(bytes.length<100||bytes.length>3000000||(slip.mime==='image/jpeg'?!(b[0]===255&&b[1]===216&&b[2]===255):!(b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71)))throw Error('ไฟล์สลิปไม่ถูกต้อง');return bytes;
}
function submit_(input){
  let h=ownedHold_(input);const existing=findRow_('Orders',h.id);if(existing){h.state='submitted';saveHold_(h);return {id:h.id,status:existing.data.status,orderNumber:existing.data.orderNumber||h.id,customerEmailStatus:existing.data.customerEmailStatus||'pending'};}
  if(h.state!=='held'||h.expiresAt<=Date.now())throw Error('หมดเวลาจอง กรุณาติดต่อผู้ขายหากโอนแล้ว');
  const s=configuration_();if(ShopCore.campaignState(s,Date.now())!=='open')throw Error('รอบสั่งซื้อนี้ปิดแล้ว กรุณาติดต่อผู้ขายหากโอนแล้ว');
  // Recheck all product deadlines on the server even if the checkout tab was left open.
  h.items.forEach(i=>{const r=ShopCore.productRule(i,s);if(r.hidden||Date.now()<Date.parse(r.opensAt)||Date.now()>=Date.parse(r.closesAt))throw Error('หมดเวลาสั่งสินค้าบางรายการ กรุณาติดต่อผู้ขายหากโอนแล้ว');});
  const recipient=ShopCore.recipient(input.recipient),bytes=validateSlip_(input.slip),bankSlip=ShopCore.parseBankSlipQr(input.slip.qrText),qrHash=hash_('thai-bank-slip:'+bankSlip.sendingBank+':'+bankSlip.transRef),legacyQrHash=hash_(input.slip.qrText.trim()),imageHash=hash_(input.slip.base64);
  if(!recipient.email)throw Error('กรุณากรอกอีเมลสำหรับรับเลขคำสั่งซื้อ');
  const orders=orders_();if(orders.some(o=>o.id!==h.id&&(o.qrHash===qrHash||o.qrHash===legacyQrHash||o.imageHash===imageHash)))throw Error('ข้อมูลสลิปนี้เคยถูกส่งแล้ว กรุณาติดต่อผู้ขาย');
  transaction_(sourcePaths_(h),tx=>{assertSource_(tx,h.source);if(tx.get('onlineReservations/'+h.id)?.state!=='held')throw Error('การจองไม่พร้อม กรุณาติดต่อผู้ขาย');});
  const folder=DriveApp.getFolderById(props_().getProperty('SLIP_FOLDER_ID'));
  let file=h.slipFileId?DriveApp.getFileById(h.slipFileId):folder.createFile(Utilities.newBlob(bytes,input.slip.mime,h.id+(input.slip.mime==='image/png'?'.png':'.jpg')));
  h.slipFileId=file.getId();saveHold_(h);
  const order={id:h.id,orderNumber:newOrderNumber_(orders),customerEmailStatus:'pending',lookupReady:false,receivedAt:Date.now(),status:'pending',recipient,items:h.items,goodsCents:h.goodsCents,shippingCents:h.shippingCents,totalCents:h.totalCents,shipping:h.shipping,slipFileId:file.getId(),qrRead:true,slipFormat:'thai-bank-mini-qr',qrHash,imageHash,emailStatus:'pending',tracking:'',source:h.source,stock:h.stock};
  writeOrder_(order);h.state='submitted';saveHold_(h);
  // Once the private row exists cleanup will never release this order's stock.
  try{transaction_(['onlineReservations/'+h.id],tx=>tx.update('onlineReservations/'+h.id,{state:'submitted'}));}catch(e){console.error(String(e));}
  try{sendOrderEmail_(order);}catch(e){console.error('Email will retry: '+String(e));}
  try{ensureOrderLookup_(order);sendCustomerReceipt_(order);}catch(e){console.error('Customer receipt will retry');}
  return {id:order.id,status:order.status,orderNumber:order.orderNumber,customerEmailStatus:order.customerEmailStatus};
}
function cell_(v){return typeof v==='string'&&/^[=+@-]/.test(v)?"'"+v:v;}
function writeOrder_(o){const r=findRow_('Orders',o.id),s=sheet_('Orders');const values=[o.id,new Date(o.receivedAt),o.status,o.recipient.name,o.recipient.contact,o.recipient.phone,o.recipient.address,o.recipient.postal,o.shipping,o.goodsCents/100,o.shippingCents/100,o.totalCents/100,o.items.map(i=>i.name+' × '+i.qty+(i.mode==='preorder'?' (พรีออร์เดอร์)':'')).join('\n'),o.recipient.note,o.slipFileId,'อ่าน QR สำเร็จ',o.emailStatus,o.tracking,JSON.stringify(o)].map(cell_);s.getRange(r?r.row:Math.max(6,s.getLastRow()+1),2,1,values.length).setValues([values]);SpreadsheetApp.flush();}
function orders_(){const s=sheet_('Orders'),last=s.getLastRow();return last<6?[]:s.getRange(6,20,last-5,1).getValues().map(r=>r[0]).filter(Boolean).map(JSON.parse);}
function sendOrderEmail_(o){if(o.emailStatus==='sent')return;MailApp.sendEmail({to:props_().getProperty('NOTIFY_EMAIL')||'dyzaza077@gmail.com',subject:'ออร์เดอร์เก็บตกใหม่ '+(o.orderNumber||o.id),body:'ได้รับออร์เดอร์แล้ว (รอตรวจชำระเงิน)\n'+o.items.map(i=>i.name+' × '+i.qty).join('\n')+'\nค่าสินค้า '+o.goodsCents/100+' บาท\nค่าส่ง ('+ShopCore.shippingLabel(o.shipping)+') '+o.shippingCents/100+' บาท\nรวม '+o.totalCents/100+' บาท\n\nดูที่อยู่และสลิปใน Dashboard ผู้ดูแล\n'+props_().getProperty('ADMIN_URL')});o.emailStatus='sent';writeOrder_(o);}
function adminList_(input){const s=configuration_(),light=input?.includeCatalog===false,source=light?null:source_(s);return {settings:s,sharedStock:light?props_().getProperty('SHARED_STOCK_ENABLED')==='true':source.sharedStock===true,catalogReady:!light,catalog:light?[]:source.products,inventoryReady:light?!!props_().getProperty('ONLINE_INVENTORY_ID'):!source.needsInitialization,events:light?[]:list_('posEvents').filter(e=>e.status==='active').map(e=>({docId:e.docId,name:e.name})),accounts:light?[]:list_('accounts').map(a=>({docId:a.docId,name:a.name})),accountId:props_().getProperty('ACCOUNT_ID')||'',orders:orders_().map(o=>adminOrder_(o)),reservationIssues:reservationIssues_()};}

function detail_(id){const r=findRow_('Orders',id);if(!r)throw Error('ไม่พบออร์เดอร์');return {order:r.data,...slip_(id,r.data)};}
function slip_(id,order){
  const o=order||findRow_('Orders',id)?.data;if(!o)throw Error('ไม่พบออร์เดอร์');
  const key='privateSlip:'+hash_(o.slipFileId),cache=CacheService.getScriptCache(),cached=cache.get(key);if(cached)return {slip:cached};
  const file=DriveApp.getFileById(o.slipFileId),image='data:'+file.getMimeType()+';base64,'+Utilities.base64Encode(file.getBlob().getBytes());if(image.length<90000)cache.put(key,image,300);return {slip:image};
}
function newOrderNumber_(orders){
  const used=new Set(orders.map(o=>o.orderNumber));for(let n=0;n<10;n++){const random=parseInt(Utilities.getUuid().replace(/-/g,'').slice(0,12),16).toString(36).toUpperCase().padStart(8,'0').slice(-8),code='YL'+random+'TH';if(!used.has(code))return code;}throw Error('กรุณาลองส่งคำสั่งซื้ออีกครั้ง');
}
function normalizedEmail_(email){return String(email||'').trim().toLowerCase();}
function ensureOrderLookup_(o){
  if(!o.orderNumber||!o.recipient.email)return;
  const path='onlineOrderLookup/'+hash_(o.orderNumber);transaction_([path],tx=>{const previous=tx.get(path);if(previous&&previous.orderId!==o.id)throw Error('เลขคำสั่งซื้อซ้ำ กรุณาติดต่อผู้ดูแล');tx.set(path,{orderId:o.id,emailHash:hash_(normalizedEmail_(o.recipient.email))});});
  o.lookupReady=true;writeOrder_(o);
}
function trackOrder_(input){
  const code=String(input.orderNumber||'').trim().toUpperCase(),notFound='ไม่พบคำสั่งซื้อ กรุณาตรวจเลขคำสั่งซื้อให้ตรงกับอีเมลยืนยัน';
  if(!/^YL[A-Z0-9]{8}TH$/.test(code))throw Error(notFound);
  const cache=CacheService.getScriptCache(),key='trackingFailures:'+hash_(code),attempts=Number(cache.get(key)||0);if(attempts>=10)throw Error('กรุณารอ 5 นาทีแล้วลองตรวจสถานะอีกครั้ง');
  const lookup=get_('onlineOrderLookup/'+hash_(code)),o=lookup?findRow_('Orders',lookup.orderId)?.data:null;
  if(!o||o.orderNumber!==code){cache.put(key,String(attempts+1),300);throw Error(notFound);}cache.remove(key);
  return {orderNumber:o.orderNumber,status:o.status,receivedAt:o.receivedAt,updatedAt:o.updatedAt||o.receivedAt,shipping:o.shipping,tracking:o.tracking||'',items:o.items.map(i=>({name:i.name,qty:i.qty,mode:i.mode})),goodsCents:o.goodsCents,shippingCents:o.shippingCents,totalCents:o.totalCents};
}
function sendCustomerReceipt_(o,force){
  if(!o.recipient.email||!o.orderNumber||(!force&&o.customerEmailStatus==='sent'))return;
  const money=c=>(c/100).toFixed(2)+' บาท',shippingMessage=configuration_().shippingMessage||'';
  MailApp.sendEmail({to:o.recipient.email,subject:'ยืนยันคำสั่งซื้อ '+o.orderNumber+' | Akanezz2314',body:'ได้รับคำสั่งซื้อเรียบร้อยค่ะ\nเลขคำสั่งซื้อ: '+o.orderNumber+'\n\nรายการสินค้า\n'+o.items.map(i=>i.name+' × '+i.qty+' — '+money(Math.round(i.price*100)*i.qty)).join('\n')+'\n\nค่าสินค้า: '+money(o.goodsCents)+'\nค่าจัดส่ง ('+ShopCore.shippingLabel(o.shipping)+'): '+money(o.shippingCents)+'\nยอดรวม: '+money(o.totalCents)+'\n\nข้อมูลจัดส่ง\nชื่อผู้รับ: '+o.recipient.name+'\nเบอร์โทร: '+o.recipient.phone+'\nที่อยู่: '+o.recipient.address+' '+o.recipient.postal+'\n\nกำหนดจัดส่ง: '+shippingMessage+'\nสินค้าพร้อมส่งและพรีออร์เดอร์จะจัดส่งพร้อมกันทั้งหมดค่ะ\n\nเช็กสถานะจัดส่งและเลขพัสดุ\nhttps://akanemui2314.github.io/Akane_Pos_Web/shop/track.html#order='+o.orderNumber+'\n\nวิธีเช็คสถานะ: กรอกเลขคำสั่งซื้อ เพื่อดูสถานะของตัวเอง\nกรุณาเก็บเลขคำสั่งซื้อไว้เป็นส่วนตัวค่ะ\n\nหากมีคำถามเพิ่มเติม หรือพบเจอปัญหา ติดต่อ Facebook: นุเนะ แมวเม่น | X : @Akanezz2314 หรือ Facebook : Pa Li\n\nขอบคุณสำหรับการอุดหนุนนะคะ !'});
  o.customerEmailStatus='sent';o.customerEmailSentAt=Date.now();writeOrder_(o);
}
function resendCustomerReceipt_(input){const o=findRow_('Orders',input.id)?.data;if(!o)throw Error('ไม่พบออร์เดอร์');if(!o.recipient.email)throw Error('กรุณาเพิ่มอีเมลลูกค้าในข้อมูลผู้รับก่อน');if(!o.orderNumber)o.orderNumber=newOrderNumber_(orders_());ensureOrderLookup_(o);sendCustomerReceipt_(o,true);return {sent:true,orderNumber:o.orderNumber};}
// Return only fields needed by the authenticated dashboard, after persistence succeeds.
function adminOrder_(o){
  const result={};for(const key of ['id','orderNumber','receivedAt','updatedAt','archivedAt','isTest','status','recipient','items','goodsCents','shippingCents','totalCents','shipping','tracking','emailStatus','customerEmailStatus','customerEmailSentAt'])if(o[key]!==undefined)result[key]=o[key];
  if(o.cancellation){result.cancellation={};for(const key of ['at','reason','previousStatus','goodsReturned','refundRequired'])if(o.cancellation[key]!==undefined)result.cancellation[key]=o.cancellation[key];}
  return result;
}
function orderStatus_(input){
  const row=findRow_('Orders',input.id);if(!row)throw Error('ไม่พบออร์เดอร์');const o=resolveStockRecord_(row.data);
  assertNoPendingRestore_(o);
  if(input.status!=='cancelled'&&get_('onlineReservations/'+o.id)?.state==='cancelled')throw Error('การยกเลิกกำลังบันทึก กรุณากดยกเลิกซ้ำเพื่อให้เสร็จสมบูรณ์');
  const allowed={pending:['paid','cancelled'],paid:['packed','cancelled'],packed:['shipped','cancelled'],shipped:['cancelled'],cancelled:[]};
  if(o.status===input.status)return {status:o.status,order:adminOrder_(o)};if(!(allowed[o.status]||[]).includes(input.status))throw Error('ไม่สามารถเปลี่ยนสถานะนี้ได้');
  if(input.status==='paid'){
    if(o.source.scope!=='online')throw Error('กรุณาสร้างสต็อกออนไลน์แยกก่อนยืนยันรับเงิน');
    const salesPath=salesPath_(o),saleId='ONLINE-'+o.id;
    transaction_([...sourceMetaPaths_(o.source),salesPath+'/'+saleId],tx=>{assertSource_(tx,o.source);if(tx.get(salesPath+'/'+saleId))return;
      tx.set(salesPath+'/'+saleId,{id:saleId,timestamp:Date.now(),dateStr:new Date().toLocaleString('th-TH'),items:o.items,totalQty:o.items.reduce((s,i)=>s+i.qty,0),totalAmount:o.goodsCents/100,accountUsed:'ออนไลน์',paymentMethod:'promptpay',note:'รอบเก็บตก / ค่าส่ง '+o.shippingCents/100+' บาท แยกจากยอดสินค้า',orderNote:o.recipient.note,onlineOrderId:o.id,shippingAmount:o.shippingCents/100,stockItems:Object.entries(o.stock).map(([docId,qty])=>({docId,qty,name:o.items.find(i=>i.docId===docId)?.name||docId}))});
    });
  }
  if(input.status==='cancelled'){
    const reason=String(input.reason||'').trim();if(!reason||reason.length>1000)throw Error('กรุณาระบุเหตุผลการยกเลิก (ไม่เกิน 1,000 ตัวอักษร)');
    if(o.status==='shipped'&&input.goodsReturned!==true)throw Error('สินค้าส่งแล้ว กรุณายืนยันว่าได้รับสินค้าคืนก่อนคืนสต็อก');
    const salesPath=salesPath_(o),salePath=salesPath+'/ONLINE-'+o.id;
    // Return stock and remove the sale from active totals in the same transaction.
    // Keep the full original sale privately on the order for recovery/audit.
    const result=transaction_([...sourcePaths_(o),salePath],tx=>{
      const marker=tx.get('onlineReservations/'+o.id);if(!marker)throw Error('ไม่พบข้อมูลจอง ต้องตรวจสต็อกกับผู้ขาย');
      const sale=tx.get(salePath);if(marker.state==='cancelled')return {sale:null};
      if(marker.state==='expired')throw Error('การจองนี้หมดเวลาแล้ว กรุณาตรวจประวัติ');
      assertSource_(tx,o.source);
      Object.entries(o.stock).forEach(([id,qty])=>{const product=tx.get(o.source.path+'/'+id);if(!product||!Number.isSafeInteger(product.stock)||!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(product.stock+qty))throw Error('สินค้าต้นทางเปลี่ยนแล้ว ต้องตรวจสต็อกกับผู้ขาย');tx.update(o.source.path+'/'+id,{stock:product.stock+qty});});
      tx.update('onlineReservations/'+o.id,{state:'cancelled',cancellationId:random_(),cancelledAt:Date.now(),cancelReason:reason,previousStatus:o.status,voidedSale:sale||null});
      if(sale)tx.delete(salePath);return {sale};
    });
    const marker=get_('onlineReservations/'+o.id);o.cancellation={id:marker.cancellationId||null,at:marker.cancelledAt,reason:marker.cancelReason,previousStatus:marker.previousStatus,goodsReturned:input.goodsReturned===true,refundRequired:!!marker.voidedSale,voidedSale:marker.voidedSale||result.sale||null};
    const h=findRow_('Reservations',o.id)?.data;if(h){h.state='cancelled';saveHold_(h);}CacheService.getScriptCache().remove('catalog');
  }
  if(input.status==='shipped'){const tracking=String(input.tracking||'').trim();if(!tracking||tracking.length>100)throw Error('กรุณาระบุเลขพัสดุ');o.tracking=tracking;}
  o.status=input.status;o.updatedAt=Date.now();writeOrder_(o);return {status:o.status,order:adminOrder_(o)};
}
function editOrder_(input){
  const row=findRow_('Orders',input.id);if(!row)throw Error('ไม่พบออร์เดอร์');const o=row.data;
  if(o.status==='cancelled'||o.archivedAt||get_('onlineReservations/'+o.id)?.state==='cancelled')throw Error('ไม่สามารถแก้ออร์เดอร์ที่ยกเลิกหรือลบจากรายการแล้ว');
  const recipient=ShopCore.recipient(input.recipient),tracking=String(input.tracking||'').trim();if(tracking.length>100||(o.status==='shipped'&&!tracking))throw Error('กรุณาตรวจเลขพัสดุ');
  o.audit=o.audit||[];o.audit.push({at:Date.now(),action:'edit',previousRecipient:o.recipient,previousTracking:o.tracking});
  const changedEmail=normalizedEmail_(o.recipient.email)!==normalizedEmail_(recipient.email);o.recipient=recipient;o.tracking=tracking;o.updatedAt=Date.now();if(changedEmail){o.customerEmailStatus='pending';o.lookupReady=false;}if(recipient.email&&!o.orderNumber)o.orderNumber=newOrderNumber_(orders_());writeOrder_(o);if(changedEmail&&recipient.email)ensureOrderLookup_(o);return {saved:true,order:adminOrder_(o)};
}
function archiveOrder_(input){
  const row=findRow_('Orders',input.id);if(!row)throw Error('ไม่พบออร์เดอร์');const o=row.data;
  assertNoPendingRestore_(o);
  if(o.status!=='cancelled')throw Error('กรุณายกเลิกและคืนสต็อกก่อนลบประวัติ');
  if(typeof input.archived!=='boolean')throw Error('ข้อมูลการลบไม่ถูกต้อง');
  o.archivedAt=input.archived?(o.archivedAt||Date.now()):null;o.updatedAt=Date.now();writeOrder_(o);return {archived:!!o.archivedAt,order:adminOrder_(o)};
}
function assertNoPendingRestore_(o){
  if(o.status!=='cancelled'||!o.cancellation)return;
  const marker=get_('onlineReservations/'+o.id);if(marker?.state==='submitted'&&marker.restoration?.requestKey===hash_(JSON.stringify(o.cancellation)))throw Error('การกู้คืนกำลังบันทึก กรุณากดกู้คืนซ้ำให้เสร็จก่อนทำรายการอื่น');
}
function restoreOrder_(input){
  let o=findRow_('Orders',input.id)?.data;if(!o)throw Error('ไม่พบออร์เดอร์');o=resolveStockRecord_(o);
  if(o.source?.scope!=='online'||!o.source.inventoryId||(!o.source.sharedStock&&o.source.path!=='onlineInventories/'+o.source.inventoryId+'/products'))throw Error('กรุณาตรวจสต็อกออนไลน์ต้นทางก่อนกู้คืนออร์เดอร์');
  if(o.status!=='cancelled'){
    const marker=get_('onlineReservations/'+o.id);if(o.restoration?.id&&marker?.state==='submitted'&&marker.restoration?.id===o.restoration.id)return {restored:true,order:adminOrder_(o)};
    throw Error('ไม่สามารถกู้คืนออร์เดอร์ที่ยังไม่ได้ยกเลิก');
  }
  const cancellation=o.cancellation,target=cancellation?.previousStatus;if(!['pending','paid','packed','shipped'].includes(target))throw Error('ไม่พบสถานะเดิมของออร์เดอร์ กรุณาตรวจประวัติก่อนกู้คืน');
  if(target==='shipped'&&(!String(o.tracking||'').trim()||String(o.tracking).length>100))throw Error('กรุณาตรวจเลขพัสดุเดิมก่อนกู้คืนออร์เดอร์ที่ส่งแล้ว');
  const h=findRow_('Reservations',o.id)?.data;if(!h)throw Error('ไม่พบข้อมูลการจองเดิม กรุณาตรวจประวัติก่อนกู้คืน');
  const requestKey=hash_(JSON.stringify(cancellation)),salePath=salesPath_(o)+'/ONLINE-'+o.id,restoreId=random_();
  const restored=transaction_([...sourcePaths_(o),salePath],tx=>{
    const marker=tx.get('onlineReservations/'+o.id);if(!marker)throw Error('ไม่พบข้อมูลจองเดิม กรุณาตรวจสต็อกก่อนกู้คืน');
    // A committed restoration can outlive a failed Sheet write. Reuse its receipt.
    if(marker.state==='submitted'&&marker.restoration?.requestKey===requestKey)return marker.restoration;
    if(marker.state!=='cancelled'||marker.cancelledAt!==cancellation.at||marker.previousStatus!==target||(cancellation.id&&marker.cancellationId!==cancellation.id))throw Error('ข้อมูลการยกเลิกเปลี่ยนแล้ว กรุณาตรวจประวัติก่อนกู้คืน');
    if(props_().getProperty('ONLINE_INVENTORY_ID')!==o.source.inventoryId)throw Error('สต็อกออนไลน์ต้นทางเปลี่ยนแล้ว กรุณาตรวจประวัติก่อนกู้คืน');
    assertSource_(tx,o.source);const meta=tx.get('onlineInventories/'+o.source.inventoryId);if(meta.eventId!==o.source.id||(meta.revision||'')!==(o.source.revision||''))throw Error('สต็อกออนไลน์ต้นทางเปลี่ยนแล้ว กรุณาตรวจประวัติก่อนกู้คืน');
    const stock=Object.entries(o.stock||{}).map(([id,qty])=>{const product=tx.get(o.source.path+'/'+id);if(!product||!Number.isSafeInteger(product.stock)||!Number.isSafeInteger(qty)||qty<1)throw Error('สินค้าต้นทางเปลี่ยนแล้ว กรุณาตรวจสต็อกก่อนกู้คืน');if(product.stock<qty)throw Error('สินค้า '+(product.name||id)+' มีสต็อกไม่พอสำหรับกู้คืนออร์เดอร์');return {id,qty,stock:product.stock};});
    if(tx.get(salePath))throw Error('ข้อมูลยอดขายเดิมไม่ตรง กรุณาตรวจประวัติก่อนกู้คืน');
    const sale=marker.voidedSale||cancellation.voidedSale;if(target!=='pending'&&(!sale||sale.id!=='ONLINE-'+o.id||sale.onlineOrderId!==o.id))throw Error('ไม่พบยอดขายเดิมของออร์เดอร์ กรุณาตรวจประวัติก่อนกู้คืน');
    if(target==='pending'&&sale)throw Error('ข้อมูลยอดขายเดิมไม่ตรงกับสถานะรอตรวจชำระเงิน');
    const receipt={id:restoreId,requestKey,at:Date.now(),status:target,cancellationId:marker.cancellationId||cancellation.id||random_(),cancellation};
    stock.forEach(p=>tx.update(o.source.path+'/'+p.id,{stock:p.stock-p.qty}));if(sale)tx.set(salePath,sale);
    tx.update('onlineReservations/'+o.id,{state:'submitted',restoration:receipt});return receipt;
  });
  CacheService.getScriptCache().remove('catalog');h.state='submitted';saveHold_(h);
  o.audit=o.audit||[];if(!o.audit.some(a=>a.action==='restore'&&a.restorationId===restored.id))o.audit.push({at:restored.at,action:'restore',restorationId:restored.id,previousCancellation:restored.cancellation,previousArchivedAt:o.archivedAt||null});
  o.status=restored.status;o.archivedAt=null;o.updatedAt=restored.at;o.restoration={id:restored.id,at:restored.at,status:restored.status,cancellationId:restored.cancellationId};o.cancellation={...restored.cancellation,restoredAt:restored.at,restorationId:restored.id};writeOrder_(o);return {restored:true,order:adminOrder_(o)};
}
function markTestOrder_(input){
  if(typeof input.isTest!=='boolean')throw Error('ข้อมูลการทำเครื่องหมายทดสอบไม่ถูกต้อง');
  const o=findRow_('Orders',input.id)?.data;if(!o)throw Error('ไม่พบออร์เดอร์');
  if((o.isTest===true)===input.isTest)return {saved:true,order:adminOrder_(o)};
  o.audit=o.audit||[];o.audit.push({at:Date.now(),action:'testOrder',previousIsTest:o.isTest===true,isTest:input.isTest});
  o.isTest=input.isTest;o.updatedAt=Date.now();writeOrder_(o);return {saved:true,order:adminOrder_(o)};
}
function clearTestOrder_(input){
  const o=findRow_('Orders',input.id)?.data;if(!o)throw Error('ไม่พบออร์เดอร์');
  if(o.isTest!==true)throw Error('กรุณาทำเครื่องหมายเป็นออร์เดอร์ทดสอบก่อนล้างประวัติ');
  if(o.status==='shipped')throw Error('สินค้าส่งแล้ว กรุณายกเลิกผ่านขั้นตอนปกติและยืนยันรับสินค้าคืนก่อนล้างประวัติ');
  // Keep the existing atomic stock/sale reversal and its retry marker intact.
  orderStatus_({id:o.id,status:'cancelled',reason:'ล้างออร์เดอร์ทดสอบ'});
  const result=archiveOrder_({id:o.id,archived:true});return {cleared:true,order:result.order};
}
function saveSettings_(input){const s=ShopCore.validateSettings(input.settings),old=configuration_();
  if(props_().getProperty('ONLINE_INVENTORY_ID')&&old.sourceEventId!==s.sourceEventId)throw Error('สต็อกออนไลน์แยกแล้ว ไม่สามารถเปลี่ยนงานต้นทางทับชุดนี้ได้');
  if(old.sourceEventId!==s.sourceEventId&&(activeReservations_().length||orders_().some(o=>o.status==='pending')))throw Error('ยังมีการจองหรือออร์เดอร์รอตรวจ กรุณาจัดการก่อนเปลี่ยนงานต้นทาง');
  if(input.accountId){if(!list_('accounts').some(a=>a.docId===input.accountId))throw Error('บัญชีไม่ถูกต้อง');props_().setProperty('ACCOUNT_ID',input.accountId);}
  if(s.enabled){const source=source_(s);if(!source.editable)throw Error('สินค้าไม่ใช่งานปัจจุบัน');account_();}
  putConfiguration_(s);return {saved:true};}
function activeReservations_(){const s=sheet_('Reservations');if(s.getLastRow()<6)return [];return s.getRange(6,5,s.getLastRow()-5,1).getValues().map(r=>r[0]).filter(Boolean).map(JSON.parse).filter(h=>['held','preparing'].includes(h.state));}
function reservationIssues_(){return activeReservations_().filter(h=>h.expiresAt<=Date.now()).map(h=>({id:h.id,message:'รอคืนสต็อก / ตรวจงานต้นทาง',expiresAt:h.expiresAt}));}
function maintenance(){const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;try{activeReservations_().filter(h=>h.expiresAt<=Date.now()).slice(0,30).forEach(h=>{try{release_(h,'expired');}catch(e){console.error(h.id+': '+e.message);}});orders_().filter(o=>o.emailStatus!=='sent').slice(0,10).forEach(o=>{try{sendOrderEmail_(o);}catch(e){console.error(String(e));}});orders_().filter(o=>o.recipient.email&&o.orderNumber&&(!o.lookupReady||o.customerEmailStatus!=='sent')).slice(0,10).forEach(o=>{try{if(!o.lookupReady)ensureOrderLookup_(o);sendCustomerReceipt_(o);}catch(e){console.error('Customer receipt retry failed');}});}finally{lock.releaseLock();}}
function setup(){
  const p=props_();if(!p.getProperty('SHEET_ID'))throw Error('กรุณาตั้ง SHEET_ID เป็นชีตที่นำเข้าใหม่ก่อน');
  for(const [name,headers] of [['Orders',ORDER_HEADERS],['Reservations',HOLD_HEADERS]]){const s=sheet_(name);const found=s.getRange(5,2,1,headers.length).getValues()[0];if(JSON.stringify(found)!==JSON.stringify(headers))throw Error('หัวตาราง '+name+' ไม่ตรง หยุดเพื่อรักษาข้อมูลเดิม');}
  if(!p.getProperty('ADMIN_KEY'))p.setProperty('ADMIN_KEY',random_());
  p.setProperty('NOTIFY_EMAIL','dyzaza077@gmail.com');
  if(!p.getProperty('SLIP_FOLDER_ID'))p.setProperty('SLIP_FOLDER_ID',DriveApp.createFolder('Akane เก็บตก ธ.ค. 2569 — สลิปส่วนตัว').getId());
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='maintenance'))ScriptApp.newTrigger('maintenance').timeBased().everyMinutes(1).create();
  // Deployment remains paused until an account and source event have been reviewed.
  return {ready:true,sheetUrl:SpreadsheetApp.openById(p.getProperty('SHEET_ID')).getUrl()};
}
