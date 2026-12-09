// This deployment points only to the new private workbook and new POS shop pages.
function initializeShop(){
  props_().setProperty('SHEET_ID','1cZ0a5OFUvgfflx0vamKpT2uo9z8rY_5TZABnUCWWICE');
  props_().setProperty('ADMIN_URL','https://akanemui2314.github.io/Akane_Pos_Web/shop/admin.html');
  return setup();
}
function checkShopDeployment(){
  const s=configuration_(),source=source_(s),accounts=list_('accounts');
  const account=accounts.find(a=>String(a.promptpay||'').replace(/[^0-9]/g,'')==='0850914836');
  if(!account)throw Error('Expected POS receiving account missing');
  props_().setProperty('ACCOUNT_ID',account.docId);
  const candidate=source.products.find(p=>p.kind!=='bundle'&&Number(p.stock)>0);
  const quote=ShopCore.quote([{docId:candidate.docId,qty:1}],source.products,Object.assign({},s,{enabled:true}),'registered',Date.now());
  console.log(JSON.stringify({event:source.name,eventEditable:source.editable,products:source.products.length,preorders:source.products.filter(p=>ShopCore.productRule(p,s).mode==='preorder').map(p=>p.name),receiver:account.name,shopPaused:!s.enabled,sampleTotalCents:quote.totalCents,notificationEmail:props_().getProperty('NOTIFY_EMAIL')}));
}
function enableShop(){
  const s=configuration_(),source=source_(s);if(!source.editable)throw Error('Stock source is no longer current');account_();s.enabled=true;putConfiguration_(s);
  props_().setProperty('ADMIN_URL','https://akanemui2314.github.io/Akane_Pos_Web/shop/admin.html');
  console.log('POS shop enabled; existing orders and stock were not changed');
}
function sendShopTestNotification(){
  if(props_().getProperty('SETUP_TEST_SENT'))return;
  MailApp.sendEmail({to:'dyzaza077@gmail.com',subject:'TEST — ระบบแจ้งออร์เดอร์ร้านเก็บตก POS',body:'นี่คืออีเมลทดสอบระบบแจ้งออร์เดอร์ ไม่ใช่คำสั่งซื้อจริง และไม่ได้หักสต็อก\n\nหลังร้าน: https://akanemui2314.github.io/Akane_Pos_Web/shop/admin.html'});
  props_().setProperty('SETUP_TEST_SENT',String(Date.now()));console.log('Setup notification sent');
}

// One-time, retry-safe cutover. Does not reset settings, orders, slips or accounts.
function separateOnlineShop(){
  const lock=LockService.getScriptLock();if(!lock.tryLock(20000))throw Error('กำลังบันทึกออร์เดอร์ กรุณาลองใหม่');
  try{const config=configuration_();if(!props_().getProperty('ONLINE_PAUSE_PREVIOUS'))props_().setProperty('ONLINE_PAUSE_PREVIOUS',config.enabled?'enabled':'disabled');config.enabled=false;putConfiguration_(config);const result=initializeOnlineInventory_();const source=source_(configuration_());console.log(JSON.stringify({initialized:result.initialized,onlineProducts:source.products.length,independentStock:source.scope==='online',ordersPreserved:orders_().length}));}finally{lock.releaseLock();}
}

function resumeOnlineShop(){
  if(!props_().getProperty('ONLINE_INVENTORY_ID'))throw Error('Independent inventory missing');
  const config=configuration_();config.enabled=props_().getProperty('ONLINE_PAUSE_PREVIOUS')!=='disabled';putConfiguration_(config);
  console.log(JSON.stringify({independentStock:true,shopEnabled:config.enabled,ordersPreserved:orders_().length}));
}

// Public OAuth client ID of the separate identity-only portal, not a credential.
function configureSharedAdminIdentity(){
  props_().setProperty('GOOGLE_IDENTITY_AUDIENCE','556616698843-orjqejloebkvukvg2h9nltcq4g1otikv.apps.googleusercontent.com');
  console.log('Shared Google sign-in configured for the two allowed administrator accounts; order data unchanged');
}

// Read-only preflight: counts and shortages only, never addresses, email or slips.
function inspectSharedOnlineStock(){beginRequest_();try{const report=inspectSharedStockPlan_();console.log(JSON.stringify(report));return report;}finally{requestCache_=null;}}
// Pause first, deploy the shared-stock-aware public backend, then allow old requests to drain.
function prepareSharedStock(){const lock=LockService.getScriptLock();if(!lock.tryLock(20000))throw Error('กำลังบันทึกออร์เดอร์ กรุณาลองใหม่');beginRequest_();try{const config=configuration_();if(!props_().getProperty('SHARED_STOCK_PAUSE_PREVIOUS'))props_().setProperty('SHARED_STOCK_PAUSE_PREVIOUS',config.enabled?'enabled':'disabled');config.enabled=false;putConfiguration_(config);props_().setProperty('SHARED_STOCK_PREPARED_AT',String(Date.now()));return {shopPaused:true};}finally{requestCache_=null;lock.releaseLock();}}
// Invoke only after public deployment and a further >=30s drain; never reopen automatically.
function shareOnlineStockWithPos(){
  const lock=LockService.getScriptLock();if(!lock.tryLock(20000))throw Error('กำลังบันทึกออร์เดอร์ กรุณาลองใหม่');beginRequest_();
  try{const prepared=Number(props_().getProperty('SHARED_STOCK_PREPARED_AT')||0);if(configuration_().enabled||!prepared||Date.now()-prepared<30000)throw Error('กรุณาพักร้าน เผยแพร่ backend ใหม่ และรอคำสั่งเดิมสิ้นสุดก่อนรวมสต็อก');const result=shareOnlineStock_();console.log(JSON.stringify(result));return result;}finally{requestCache_=null;lock.releaseLock();}
}
function resumeSharedOnlineShop(){
  const lock=LockService.getScriptLock();if(!lock.tryLock(20000))throw Error('กำลังบันทึกออร์เดอร์ กรุณาลองใหม่');beginRequest_();
  try{const config=configuration_(),source=source_(config);if(!source.sharedStock||!source.editable)throw Error('สต็อกร่วมยังไม่พร้อม');bindSharedStockRecords_(source.inventoryId);config.enabled=props_().getProperty('SHARED_STOCK_PAUSE_PREVIOUS')!=='disabled';putConfiguration_(config);return {sharedStock:true,shopEnabled:config.enabled};}finally{requestCache_=null;lock.releaseLock();}
}
