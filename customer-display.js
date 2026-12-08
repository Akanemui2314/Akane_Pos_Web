/* Payment display transport: no catalog, order or stock writes. */
(function(root){
  'use strict';
  const validKey = key => /^[a-f0-9]{64}$/.test(key || '');
  const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), n=>n.toString(16).padStart(2,'0')).join('');
  function validFrame(f, now=Date.now()) {
    return !!f && f.version===1 && Number.isSafeInteger(f.sequence) && f.sequence>0 &&
      ['idle','payment','cash','paid'].includes(f.state) && Number.isSafeInteger(f.amountCents) && f.amountCents>=0 && f.amountCents<=100000000 &&
      (f.eventName===undefined || (typeof f.eventName==='string' && f.eventName.length<=200)) &&
      typeof f.receiverName==='string' && f.receiverName.length<=200 && typeof f.qrPayload==='string' && f.qrPayload.length<=1000 &&
      Number.isFinite(f.expiresAt) && f.expiresAt>now && f.expiresAt<=now+45000 &&
      (f.state!=='payment' || (f.amountCents>0 && /^000201/.test(f.qrPayload)));
  }
  function publisher(api,key,status=()=>{}) {
    if(!validKey(key))throw Error('ลิงก์จอลูกค้าไม่ถูกต้อง');
    const ref=api.fbDoc(api.db,'customerDisplays',key), owner=randomKey();
    let sequence=0,pending=null,busy=false,stopped=false,ready=false;
    let channel=null;
    async function start() {
      await api.fbRunTransaction(api.db,async tx=>{
        const snap=await tx.get(ref),old=snap.exists()?snap.data():null;
        if(old?.frame && ['payment','cash'].includes(old.frame.state) && old.frame.expiresAt>Date.now())throw Error('จอนี้กำลังแสดงยอดชำระ กรุณาปิดการชำระเงินที่เครื่องเดิมก่อน');
        tx.set(ref,{owner,frame:null});
      });
      ready=true;
      channel=typeof BroadcastChannel==='function'?new BroadcastChannel('pos-display-'+key):null;
      status('พร้อมเปิดจอลูกค้า');
    }
    async function drain(){
      if(busy||stopped||!ready)return;busy=true;
      while(pending&&!stopped){
        const frame=pending;pending=null;
        try{
          await api.fbRunTransaction(api.db,async tx=>{
            const snap=await tx.get(ref);
            if(!snap.exists()||snap.data().owner!==owner)throw Error('จอถูกเชื่อมต่อกับเครื่องอื่นแล้ว');
            tx.update(ref,{frame});
          });
          status('อัปเดตข้อมูลชำระเงินแล้ว');
        }catch(e){status('ส่งไปจอลูกค้าไม่สำเร็จ: '+e.message);}
      }busy=false;
    }
    return {start,send(data){
      if(!ready||stopped)return;
      const frame={...data,version:1,sequence:++sequence,writerId:owner,expiresAt:Date.now()+30000};
      pending=frame;
      // Fast local delivery; cross-device delivery uses one document listener.
      channel?.postMessage({owner,frame});queueMicrotask(drain);
    },stop(){stopped=true;pending=null;channel?.close();},get owner(){return owner}};
  }
  const exported={validKey,randomKey,validFrame,publisher};
  if(typeof module!=='undefined')module.exports=exported;else root.CustomerDisplay=exported;
})(typeof window==='undefined'?globalThis:window);
