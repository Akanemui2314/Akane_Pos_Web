/* Private Google Sheets/Drive backend. Run setup() only after importing the workbook. */
const ORDER_HEADERS=['Order ID','Received at','Status','Recipient','Social account','Phone','Address','Postal code','Shipping method','Goods (THB)','Shipping (THB)','Total (THB)','Items','Customer note','Slip file ID','QR read','Email status','Tracking','Record JSON'];
const HOLD_HEADERS=['Reservation ID','State','Expires at','Record JSON'];
function props_(){return PropertiesService.getScriptProperties();}
function sheet_(name){const id=props_().getProperty('SHEET_ID');if(!id)throw Error('ยังไม่ได้เชื่อมชีต');const s=SpreadsheetApp.openById(id).getSheetByName(name);if(!s)throw Error('ไม่พบแท็บ '+name);return s;}
function configuration_(){const value=sheet_('Settings').getRange('C6').getValue();return ShopCore.validateSettings(JSON.parse(value));}
function putConfiguration_(s){sheet_('Settings').getRange('C6').setValue(JSON.stringify(s));CacheService.getScriptCache().remove('catalog');}
function json_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function doGet(e){try{const action=e?.parameter?.action||'catalog';if(action==='adminPortal')return adminPortal_();if(action!=='catalog')throw Error('ไม่รองรับคำขอนี้');return json_({ok:true,data:catalog_()});}catch(error){return json_({ok:false,error:publicError_(error)});}}
function adminPortal_(){
  // Also deployed with access MYSELF. A public deployment never treats its executing owner as the visiting user.
  const email=String(Session.getActiveUser().getEmail()||'').toLowerCase();
  if(email!=='dyzaza077@gmail.com')throw Error('กรุณาเปิดด้วยบัญชี Google ผู้ดูแลร้าน');
  const session=newAdminSession_();
  const url='https://akanemui2314.github.io/Akane_Pos_Web/shop/admin.html#session='+encodeURIComponent(session.token);
  return HtmlService.createHtmlOutput('<!doctype html><html lang="th"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><style>body{font:18px system-ui;text-align:center;background:#fff7fa;color:#6b3449;padding:60px 20px}a{display:inline-block;padding:16px 28px;border-radius:14px;background:#b2375b;color:#fff;text-decoration:none}</style><h1>หลังร้าน Akanezz2314</h1><p>เข้าสู่ระบบด้วยบัญชีผู้ดูแลแล้ว</p><a target="_top" href="'+url+'">เปิด Dashboard ออร์เดอร์</a></html>').setTitle('เข้าสู่หลังร้าน Akanezz2314');
}
function doPost(e){
  const lock=LockService.getScriptLock();
  try{
    const text=e?.postData?.contents||'';if(text.length>4500000)throw Error('ไฟล์ใหญ่เกินกำหนด');
    const input=JSON.parse(text);if(!lock.tryLock(20000))throw Error('กำลังมีคำสั่งซื้อ กรุณาลองอีกครั้ง');
    let data;switch(input.action){
      case 'reserve':data=reserve_(input);break;
      case 'submit':data=submit_(input);break;
      case 'cancelReservation':data=cancelReservation_(input);break;
      case 'login':data=login_(input);break;
      case 'googleLogin':data=googleLogin_(input);break;
      case 'adminList':authorize_(input);data=adminList_();break;
      case 'adminDetail':authorize_(input);data=detail_(input.id);break;
      case 'adminStatus':authorize_(input);data=orderStatus_(input);break;
      case 'adminEdit':authorize_(input);data=editOrder_(input);break;
      case 'adminArchive':authorize_(input);data=archiveOrder_(input);break;
      case 'adminInventory':authorize_(input);data=initializeOnlineInventory_();break;
      case 'adminSettings':authorize_(input);data=saveSettings_(input);break;
      default:throw Error('ไม่รองรับคำขอนี้');
    }return json_({ok:true,data});
  }catch(error){return json_({ok:false,error:publicError_(error)});}finally{if(lock.hasLock())lock.releaseLock();}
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
  return newAdminSession_();
}
function newAdminSession_(){const expires=Date.now()+8*3600000,nonce=random_(),body=expires+'.'+nonce;return {token:body+'.'+hmac_(body),expires};}
function hmac_(text){return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text,props_().getProperty('ADMIN_KEY'))).replace(/=+$/,'');}
function authorize_(input){const parts=String(input.token||'').split('.');if(parts.length!==3||Number(parts[0])<=Date.now()||!same_(hmac_(parts[0]+'.'+parts[1]),parts[2]))throw Error('กรุณาเข้าสู่ระบบผู้ดูแลอีกครั้ง');}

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
function source_(config){
  const inventoryId=props_().getProperty('ONLINE_INVENTORY_ID');
  if(!inventoryId){const pos=posSource_(config);return Object.assign(pos,{editable:false,needsInitialization:true});}
  const meta=get_('onlineInventories/'+inventoryId);if(!meta)throw Error('ไม่พบสต็อกออนไลน์ กรุณาตรวจหลังบ้าน');
  return {id:meta.eventId,revision:meta.revision||'',inventoryId,scope:'online',path:'onlineInventories/'+inventoryId+'/products',name:meta.name,editable:meta.status==='active',products:list_('onlineInventories/'+inventoryId+'/products')};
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
function sourceMetaPaths_(source){return source.scope==='online'?['onlineInventories/'+source.inventoryId]:['posState/current','posEvents/'+source.id];}
function assertSource_(tx,source){
  if(source.scope==='online'){if(tx.get('onlineInventories/'+source.inventoryId)?.status!=='active')throw Error('สต็อกออนไลน์ไม่พร้อม กรุณาติดต่อผู้ขาย');return;}
  const state=tx.get('posState/current')||{},meta=tx.get('posEvents/'+source.id);if((state.activeEventId||'legacy')!==source.id||state.transitionId||(meta&&meta.status!=='active')||(meta?.inventorySnapshot||'')!==source.revision)throw Error('รายการสต็อกเปลี่ยนแล้ว กรุณาติดต่อผู้ขาย');
}
function sourcePaths_(h){return [...sourceMetaPaths_(h.source),...Object.keys(h.stock).map(id=>h.source.path+'/'+id),'onlineReservations/'+h.id];}
function salesPath_(o){return o.source.scope==='online'?'onlineInventories/'+o.source.inventoryId+'/salesHistory':o.source.id==='legacy'?'salesHistory':'posEvents/'+o.source.id+'/salesHistory';}
function account_(){const s=props_().getProperty('ACCOUNT_ID');const all=list_('accounts');const a=all.find(x=>x.docId===s);if(!a||!/^0\d{9}$/.test(String(a.promptpay).replace(/[ -]/g,'')))throw Error('บัญชีรับเงินยังไม่พร้อม');return a;}
function catalog_(){
  const cache=CacheService.getScriptCache(),cached=cache.get('catalog');if(cached)return Object.assign(JSON.parse(cached),{serverNow:Date.now()});
  const s=configuration_(),source=source_(s);const publicSettings=Object.assign({},s,{enabled:s.enabled&&source.editable});
  const products=source.products.filter(p=>!ShopCore.productRule(p,s).hidden).map(p=>({docId:p.docId,name:p.name,price:p.price,stock:p.stock,category:p.category,person:p.person,image:p.image,kind:p.kind||'single',components:p.components||[],sortOrder:p.sortOrder||0}));
  // Undefined values are removed by JSON.stringify. Never return private Sheet or Drive data.
  const result={settings:publicSettings,products,eventName:source.name,serverNow:Date.now()};const text=JSON.stringify(result);if(text.length<95000)cache.put('catalog',text,5);return result;
}
function findRow_(name,id){const s=sheet_(name),last=s.getLastRow();if(last<6)return null;const rows=s.getRange(6,2,last-5,name==='Orders'?19:4).getValues();const i=rows.findIndex(r=>r[0]===id);return i<0?null:{sheet:s,row:i+6,values:rows[i],data:JSON.parse(rows[i][name==='Orders'?18:3])};}
function saveHold_(h){const s=sheet_('Reservations'),r=findRow_('Reservations',h.id),values=[h.id,h.state,new Date(h.expiresAt),JSON.stringify(h)];s.getRange(r?r.row:Math.max(6,s.getLastRow()+1),2,1,4).setValues([values]);SpreadsheetApp.flush();return h;}
function ownedHold_(input){const r=findRow_('Reservations',input.id);if(!r||!same_(r.data.tokenHash,hash_(input.reservationToken||'')))throw Error('ไม่พบการจอง กรุณากลับไปตรวจตะกร้า');return r.data;}
function publicHold_(h){return {id:h.id,state:h.state,items:h.items,goodsCents:h.goodsCents,shippingCents:h.shippingCents,totalCents:h.totalCents,shipping:h.shipping,expiresAt:h.expiresAt,serverNow:Date.now(),receiver:h.receiver,qrPayload:h.qrPayload};}
function reserve_(input){
  if(!/^[a-f0-9]{32}$/.test(input.id||'')||!/^[a-f0-9]{64}$/.test(input.reservationToken||''))throw Error('ข้อมูลการจองไม่ถูกต้อง');
  const previous=findRow_('Reservations',input.id);if(previous){const h=ownedHold_(input);if(['held','preparing'].includes(h.state))return finishReservation_(h);if(h.state==='submitted')return {submitted:true,id:h.id};throw Error('หมดเวลาจองแล้ว กรุณาเริ่มใหม่');}
  const s=configuration_(),source=source_(s);if(!source.editable)throw Error('รายการสต็อกเปลี่ยนแล้ว กรุณาติดต่อผู้ขาย');
  const account=account_(),q=ShopCore.quote(input.lines,source.products,s,input.shipping,Date.now());
  const h=Object.assign(q,{id:input.id,tokenHash:hash_(input.reservationToken),state:'preparing',createdAt:Date.now(),source:{id:source.id,revision:source.revision,path:source.path,...(source.scope==='online'?{scope:'online',inventoryId:source.inventoryId}:{})},receiver:account.name,qrPayload:ShopCore.promptpay(account.promptpay,q.totalCents,input.id.toUpperCase())});
  saveHold_(h);return finishReservation_(h);
}
function finishReservation_(h){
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
  const bytes=Utilities.base64Decode(slip.base64);const b=bytes.map(x=>(x+256)%256);if(bytes.length<100||bytes.length>3000000||(slip.mime==='image/jpeg'?!(b[0]===255&&b[1]===216&&b[2]===255):!(b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71)))throw Error('ไฟล์สลิปไม่ถูกต้อง');return bytes;
}
function submit_(input){
  let h=ownedHold_(input);const existing=findRow_('Orders',h.id);if(existing){h.state='submitted';saveHold_(h);return {id:h.id,status:existing.data.status};}
  if(h.state!=='held'||h.expiresAt<=Date.now())throw Error('หมดเวลาจอง กรุณาติดต่อผู้ขายหากโอนแล้ว');
  const s=configuration_();if(ShopCore.campaignState(s,Date.now())!=='open')throw Error('รอบสั่งซื้อนี้ปิดแล้ว กรุณาติดต่อผู้ขายหากโอนแล้ว');
  // Recheck all product deadlines on the server even if the checkout tab was left open.
  h.items.forEach(i=>{const r=ShopCore.productRule(i,s);if(r.hidden||Date.now()<Date.parse(r.opensAt)||Date.now()>=Date.parse(r.closesAt))throw Error('หมดเวลาสั่งสินค้าบางรายการ กรุณาติดต่อผู้ขายหากโอนแล้ว');});
  const recipient=ShopCore.recipient(input.recipient),bytes=validateSlip_(input.slip),qrHash=hash_(input.slip.qrText.trim()),imageHash=hash_(input.slip.base64);
  const orders=orders_();if(orders.some(o=>o.id!==h.id&&(o.qrHash===qrHash||o.imageHash===imageHash)))throw Error('ข้อมูลสลิปนี้เคยถูกส่งแล้ว กรุณาติดต่อผู้ขาย');
  transaction_(sourcePaths_(h),tx=>{assertSource_(tx,h.source);if(tx.get('onlineReservations/'+h.id)?.state!=='held')throw Error('การจองไม่พร้อม กรุณาติดต่อผู้ขาย');});
  const folder=DriveApp.getFolderById(props_().getProperty('SLIP_FOLDER_ID'));
  let file=h.slipFileId?DriveApp.getFileById(h.slipFileId):folder.createFile(Utilities.newBlob(bytes,input.slip.mime,h.id+(input.slip.mime==='image/png'?'.png':'.jpg')));
  h.slipFileId=file.getId();saveHold_(h);
  const order={id:h.id,receivedAt:Date.now(),status:'pending',recipient,items:h.items,goodsCents:h.goodsCents,shippingCents:h.shippingCents,totalCents:h.totalCents,shipping:h.shipping,slipFileId:file.getId(),qrRead:true,qrHash,imageHash,emailStatus:'pending',tracking:'',source:h.source,stock:h.stock};
  writeOrder_(order);h.state='submitted';saveHold_(h);
  // Once the private row exists cleanup will never release this order's stock.
  try{transaction_(['onlineReservations/'+h.id],tx=>tx.update('onlineReservations/'+h.id,{state:'submitted'}));}catch(e){console.error(String(e));}
  try{sendOrderEmail_(order);}catch(e){console.error('Email will retry: '+String(e));}
  return {id:order.id,status:order.status};
}
function cell_(v){return typeof v==='string'&&/^[=+@-]/.test(v)?"'"+v:v;}
function writeOrder_(o){const r=findRow_('Orders',o.id),s=sheet_('Orders');const values=[o.id,new Date(o.receivedAt),o.status,o.recipient.name,o.recipient.contact,o.recipient.phone,o.recipient.address,o.recipient.postal,o.shipping,o.goodsCents/100,o.shippingCents/100,o.totalCents/100,o.items.map(i=>i.name+' × '+i.qty+(i.mode==='preorder'?' (พรีออร์เดอร์)':'')).join('\n'),o.recipient.note,o.slipFileId,'อ่าน QR สำเร็จ',o.emailStatus,o.tracking,JSON.stringify(o)].map(cell_);s.getRange(r?r.row:Math.max(6,s.getLastRow()+1),2,1,values.length).setValues([values]);SpreadsheetApp.flush();}
function orders_(){const s=sheet_('Orders'),last=s.getLastRow();return last<6?[]:s.getRange(6,20,last-5,1).getValues().map(r=>r[0]).filter(Boolean).map(JSON.parse);}
function sendOrderEmail_(o){if(o.emailStatus==='sent')return;MailApp.sendEmail({to:props_().getProperty('NOTIFY_EMAIL')||'dyzaza077@gmail.com',subject:'ออร์เดอร์เก็บตกใหม่ '+o.id,body:'ได้รับออร์เดอร์แล้ว (รอตรวจชำระเงิน)\n'+o.items.map(i=>i.name+' × '+i.qty).join('\n')+'\nค่าสินค้า '+o.goodsCents/100+' บาท\nค่าส่ง '+o.shippingCents/100+' บาท\nรวม '+o.totalCents/100+' บาท\n\nดูที่อยู่และสลิปใน Dashboard ผู้ดูแล\n'+props_().getProperty('ADMIN_URL')});o.emailStatus='sent';writeOrder_(o);}
function adminList_(){const s=configuration_(),source=source_(s);return {settings:s,catalog:source.products,inventoryReady:!source.needsInitialization,events:list_('posEvents').filter(e=>e.status==='active').map(e=>({docId:e.docId,name:e.name})),accounts:list_('accounts').map(a=>({docId:a.docId,name:a.name})),accountId:props_().getProperty('ACCOUNT_ID')||'',orders:orders_().map(o=>{const copy=Object.assign({},o);delete copy.slipFileId;delete copy.qrHash;delete copy.imageHash;return copy;}),reservationIssues:reservationIssues_()};}
function detail_(id){const r=findRow_('Orders',id);if(!r)throw Error('ไม่พบออร์เดอร์');const file=DriveApp.getFileById(r.data.slipFileId);return {order:r.data,slip:'data:'+file.getMimeType()+';base64,'+Utilities.base64Encode(file.getBlob().getBytes())};}
function orderStatus_(input){
  const row=findRow_('Orders',input.id);if(!row)throw Error('ไม่พบออร์เดอร์');const o=row.data;
  if(input.status!=='cancelled'&&get_('onlineReservations/'+o.id)?.state==='cancelled')throw Error('การยกเลิกกำลังบันทึก กรุณากดยกเลิกซ้ำเพื่อให้เสร็จสมบูรณ์');
  const allowed={pending:['paid','cancelled'],paid:['packed','cancelled'],packed:['shipped','cancelled'],shipped:['cancelled'],cancelled:[]};
  if(o.status===input.status)return {status:o.status};if(!(allowed[o.status]||[]).includes(input.status))throw Error('ไม่สามารถเปลี่ยนสถานะนี้ได้');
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
      tx.update('onlineReservations/'+o.id,{state:'cancelled',cancelledAt:Date.now(),cancelReason:reason,previousStatus:o.status,voidedSale:sale||null});
      if(sale)tx.delete(salePath);return {sale};
    });
    const marker=get_('onlineReservations/'+o.id);o.cancellation={at:marker.cancelledAt,reason:marker.cancelReason,previousStatus:marker.previousStatus,goodsReturned:input.goodsReturned===true,refundRequired:!!marker.voidedSale,voidedSale:marker.voidedSale||result.sale||null};
    const h=findRow_('Reservations',o.id)?.data;if(h){h.state='cancelled';saveHold_(h);}CacheService.getScriptCache().remove('catalog');
  }
  if(input.status==='shipped'){const tracking=String(input.tracking||'').trim();if(!tracking||tracking.length>100)throw Error('กรุณาระบุเลขพัสดุ');o.tracking=tracking;}
  o.status=input.status;o.updatedAt=Date.now();writeOrder_(o);return {status:o.status};
}
function editOrder_(input){
  const row=findRow_('Orders',input.id);if(!row)throw Error('ไม่พบออร์เดอร์');const o=row.data;
  if(o.status==='cancelled'||o.archivedAt||get_('onlineReservations/'+o.id)?.state==='cancelled')throw Error('ไม่สามารถแก้ออร์เดอร์ที่ยกเลิกหรือลบจากรายการแล้ว');
  const recipient=ShopCore.recipient(input.recipient),tracking=String(input.tracking||'').trim();if(tracking.length>100||(o.status==='shipped'&&!tracking))throw Error('กรุณาตรวจเลขพัสดุ');
  o.audit=o.audit||[];o.audit.push({at:Date.now(),action:'edit',previousRecipient:o.recipient,previousTracking:o.tracking});
  o.recipient=recipient;o.tracking=tracking;o.updatedAt=Date.now();writeOrder_(o);return {saved:true};
}
function archiveOrder_(input){
  const row=findRow_('Orders',input.id);if(!row)throw Error('ไม่พบออร์เดอร์');const o=row.data;
  if(o.status!=='cancelled')throw Error('กรุณายกเลิกและคืนสต็อกก่อนลบประวัติ');
  if(typeof input.archived!=='boolean')throw Error('ข้อมูลการลบไม่ถูกต้อง');
  o.archivedAt=input.archived?(o.archivedAt||Date.now()):null;o.updatedAt=Date.now();writeOrder_(o);return {archived:!!o.archivedAt};
}
function saveSettings_(input){const s=ShopCore.validateSettings(input.settings),old=configuration_();
  if(props_().getProperty('ONLINE_INVENTORY_ID')&&old.sourceEventId!==s.sourceEventId)throw Error('สต็อกออนไลน์แยกแล้ว ไม่สามารถเปลี่ยนงานต้นทางทับชุดนี้ได้');
  if(old.sourceEventId!==s.sourceEventId&&(activeReservations_().length||orders_().some(o=>o.status==='pending')))throw Error('ยังมีการจองหรือออร์เดอร์รอตรวจ กรุณาจัดการก่อนเปลี่ยนงานต้นทาง');
  if(input.accountId){if(!list_('accounts').some(a=>a.docId===input.accountId))throw Error('บัญชีไม่ถูกต้อง');props_().setProperty('ACCOUNT_ID',input.accountId);}
  if(s.enabled){const source=source_(s);if(!source.editable)throw Error('สินค้าไม่ใช่งานปัจจุบัน');account_();}
  putConfiguration_(s);return {saved:true};}
function activeReservations_(){const s=sheet_('Reservations');if(s.getLastRow()<6)return [];return s.getRange(6,5,s.getLastRow()-5,1).getValues().map(r=>r[0]).filter(Boolean).map(JSON.parse).filter(h=>['held','preparing'].includes(h.state));}
function reservationIssues_(){return activeReservations_().filter(h=>h.expiresAt<=Date.now()).map(h=>({id:h.id,message:'รอคืนสต็อก / ตรวจงานต้นทาง',expiresAt:h.expiresAt}));}
function maintenance(){const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;try{activeReservations_().filter(h=>h.expiresAt<=Date.now()).slice(0,30).forEach(h=>{try{release_(h,'expired');}catch(e){console.error(h.id+': '+e.message);}});orders_().filter(o=>o.emailStatus!=='sent').slice(0,10).forEach(o=>{try{sendOrderEmail_(o);}catch(e){console.error(String(e));}});}finally{lock.releaseLock();}}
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
