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
