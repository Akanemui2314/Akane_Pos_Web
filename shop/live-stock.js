/* Read-only product subscriptions. No order data, credentials or stock writes. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory;
  else root.ShopLiveStock=factory(async()=>{
    const [app,store]=await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js')
    ]);
    const name='akane-shop-stock',existing=app.getApps().find(a=>a.name===name);
    const firebase=existing||app.initializeApp({apiKey:'AIzaSyBDJ--m-bsQvyWpwTUlKe-lc9pvuMtAN7k',authDomain:'akane-pos-project.firebaseapp.com',projectId:'akane-pos-project',appId:'1:855659984786:web:1e1d0b77f2094a6cb6734b'},name);
    return {...store,db:store.getFirestore(firebase)};
  });
})(typeof globalThis!=='undefined'?globalThis:this,function(load){
  'use strict';
  let sdkPromise;
  function sdk(){if(!sdkPromise)sdkPromise=Promise.resolve().then(load).catch(error=>{sdkPromise=null;throw error;});return sdkPromise;}
  function validSource(s){
    if(!s||s.projectId!=='akane-pos-project'||typeof s.eventId!=='string'||!/^[-\w]+$/.test(s.eventId)||typeof s.revision!=='string'||!/^[-\w]*$/.test(s.revision))return false;
    const expected=s.revision?'posEvents/'+s.eventId+'/inventorySnapshots/'+s.revision+'/products':s.eventId==='legacy'?'products':'posEvents/'+s.eventId+'/products';return s.path===expected;
  }
  function subscribe(source,onProducts,onError){
    let active=true,stops=[],products=null,stateReady=false,eventReady=false;
    function stop(){if(!active)return;active=false;const pending=stops;stops=[];pending.forEach(fn=>fn());}
    function fail(error){if(!active)return;stop();onError?.(error);}
    function changed(){const error=Error('รายการสต็อกเปลี่ยนแล้ว กำลังโหลดข้อมูลใหม่');error.code='STOCK_SOURCE_CHANGED';fail(error);}
    function server(snapshot){return !snapshot.metadata?.fromCache&&!snapshot.metadata?.hasPendingWrites;}
    function emit(){if(active&&stateReady&&eventReady&&products)onProducts(products);}
    function listen(api,ref,callback){const off=api.onSnapshot(ref,{includeMetadataChanges:true},snapshot=>{if(active&&server(snapshot))callback(snapshot);},fail);if(active)stops.push(off);else off();}
    if(!validSource(source)){Promise.resolve().then(()=>fail(Error('ไม่พบต้นทางสต็อกร่วมที่ถูกต้อง')));return stop;}
    sdk().then(api=>{
      if(!active)return;
      listen(api,api.doc(api.db,'posState/current'),snapshot=>{const current=snapshot.exists()?snapshot.data():{};if((current.activeEventId||'legacy')!==source.eventId||current.transitionId)return changed();stateReady=true;emit();});
      if(!active)return;
      listen(api,api.doc(api.db,'posEvents/'+source.eventId),snapshot=>{const exists=snapshot.exists(),event=exists?snapshot.data():{};if((!exists&&source.eventId!=='legacy')||(exists&&event.status!=='active')||(event.inventorySnapshot||'')!==source.revision)return changed();eventReady=true;emit();});
      if(!active)return;
      listen(api,api.collection(api.db,source.path),snapshot=>{products=snapshot.docs.map(d=>({...d.data(),docId:d.id}));emit();});
    }).catch(fail);
    return stop;
  }
  return {subscribe};
});
