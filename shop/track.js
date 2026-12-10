(function(){
  'use strict';
  const $=s=>document.querySelector(s),form=$('#tracking-form'),button=$('#tracking-submit'),result=$('#tracking-result'),message=$('#tracking-message');
  const labels={pending:'รอตรวจสอบการชำระเงิน',paid:'ยืนยันการชำระเงินแล้ว',packed:'แพ็กสินค้าแล้ว',shipped:'จัดส่งแล้ว',cancelled:'ยกเลิกคำสั่งซื้อ'};
  const entry=new URLSearchParams(location.hash.slice(1)),code=entry.get('order');
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  if(/^YL[A-Z0-9]{8}TH$/i.test(code||''))$('#tracking-code').value=code.toUpperCase();
  let busy=false,revision=0;
  function showMessage(text,error=false){message.textContent=text;message.hidden=!text;message.classList.toggle('error',error);}
  function add(tag,text,parent=result,className=''){const e=document.createElement(tag);e.textContent=text;if(className)e.className=className;parent.append(e);return e;}
  function render(order){
    result.replaceChildren();add('h2','คำสั่งซื้อ '+order.orderNumber).id='result-heading';
    add('p',labels[order.status]||'กำลังตรวจสอบสถานะ',result,'status');
    add('h3','เลขพัสดุ');add('p',order.tracking|| (order.status==='cancelled'?'คำสั่งซื้อนี้ถูกยกเลิกแล้ว':'ยังไม่มีเลขพัสดุ กรุณาตรวจสอบอีกครั้งภายหลังค่ะ'),result,'address');
    add('p','วิธีจัดส่ง: '+ShopCore.shippingLabel(order.shipping||'registered'));
    add('h3','รายการสินค้า');for(const item of order.items||[])add('p',item.name+' × '+item.qty+(item.mode==='preorder'?' (พรีออร์เดอร์)':''));
    const money=c=>new Intl.NumberFormat('th-TH',{style:'currency',currency:'THB'}).format(c/100);
    for(const [label,cents] of [['ค่าสินค้า',order.goodsCents],['ค่าจัดส่ง',order.shippingCents],['ยอดรวม',order.totalCents]]){
      const row=add('p','',result,'summary-row');add('span',label,row);add('b',money(cents),row);
    }
    result.hidden=false;
  }
  form.addEventListener('input',()=>{revision++;result.hidden=true;result.replaceChildren();showMessage('');});
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||!form.reportValidity())return;
    result.hidden=true;result.replaceChildren();const url=window.SHOP_CONFIG?.apiUrl;
    if(!url){showMessage('ยังไม่พร้อมให้ตรวจสถานะ กรุณาลองใหม่ภายหลังค่ะ',true);return;}
    const requestedRevision=++revision;busy=true;button.disabled=true;button.textContent='กำลังตรวจสอบ…';showMessage('กำลังตรวจสอบสถานะคำสั่งซื้อ…');
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
    try{
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'trackOrder',orderNumber:form.elements.orderNumber.value.trim().toUpperCase()}),signal:controller.signal});
      if(!response.ok)throw Error('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่ค่ะ');const payload=await response.json();
      if(!payload.ok)throw Error(payload.error||'ไม่พบคำสั่งซื้อ กรุณาตรวจเลขคำสั่งซื้ออีกครั้งค่ะ');
      if(requestedRevision===revision){render(payload.data);showMessage('');}
    }catch(error){if(requestedRevision===revision)showMessage(error.name==='AbortError'?'เชื่อมต่อใช้เวลานาน กรุณาลองใหม่ค่ะ':error.message,true);}
    finally{clearTimeout(timeout);busy=false;button.disabled=false;button.textContent='ดูสถานะคำสั่งซื้อ';}
  });
})();
