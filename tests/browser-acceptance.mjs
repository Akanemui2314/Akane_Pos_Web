// Run ONLY from a cua_repl session, with the documented CUA runtime handles.
// Start `npm run test:browser-fixture` first. Never point this at production.
export async function runBrowserAcceptance({cua,agent,assert,fs,resultDir,coverPath,url='http://127.0.0.1:8775/'}) {
  const browser=await agent.browsers.get('2');
  const viewport=await browser.capabilities.get('viewport');
  let tab=await cua.createBrowserTab('iab',url,{visible:false});
  const results=[];
  async function check(id,description,fn,defect) {
    try {const evidence=await fn();results.push({id,description,status:'PASS',evidence});}
    catch(error){results.push({id,description,status:'FAIL',defect,error:error.message});}
  }
  const chooseBasket=async()=>{await tab.playwright.getByText('เซ็ต AB',{exact:true}).click();await tab.playwright.getByText('อะคริลิก A',{exact:true}).click();await tab.playwright.locator('#btn-checkout').click();};
  try {
    await chooseBasket();await tab.pressKey(null,'shift+Tab');
    await tab.getAXState({emit:false});
    await check('BROWSER-01','Payment focus and basket total remain consistent',async()=>{
      assert.equal(await tab.playwright.locator('#app-main').evaluate(el=>el.hasAttribute('inert')),true);
      assert.equal(await tab.playwright.locator('#modal-payment').evaluate(el=>el.contains(document.activeElement)),true);
      const cart=await tab.playwright.locator('#cart-amount-total').innerText(),payment=await tab.playwright.locator('#pmt-amount').innerText();
      await fs.writeFile(resultDir+'/payment-stale.jpg',await tab.getScreenshot({emit:false}));assert.equal(cart,payment);return {cart,payment};
    },'DEF-04');
    await tab.reload();await tab.getAXState({emit:false});await chooseBasket();
    await tab.playwright.locator('#method-cash').click();await tab.playwright.locator('#cash-received').fill('200');await tab.playwright.locator('#cash-received').press('Tab');await tab.playwright.locator('#btn-confirm-payment').click();await tab.playwright.locator('#tab-report-btn').click();await tab.getAXState({emit:false});
    await check('BROWSER-02','Mixed basket cash sale reports physical units',async()=>{assert.equal(await tab.playwright.locator('#rpt-total-items').innerText(),'4 ชิ้น');assert.equal(await tab.playwright.locator('#rpt-total-revenue').innerText(),'฿130.00');assert.match(await tab.playwright.locator('#qa-status').innerText(),/70.00/);});
    await tab.playwright.getByRole('button',{name:'+ เพิ่มโน้ต',exact:true}).click();await tab.playwright.locator('#order-note-input').fill('QA ทดสอบโน้ต');await tab.playwright.locator('#order-note-save').click();await tab.getAXState({emit:false});
    await check('BROWSER-03','Save and display order note',async()=>assert.match(await tab.playwright.locator('#sales-history-tbody').innerText(),/QA ทดสอบโน้ต/));
    await tab.playwright.locator('#bundle-sales-summary summary').click();await tab.getAXState({emit:false});
    await check('BROWSER-04','Expand historical bundle contents',async()=>{assert.match(await tab.playwright.locator('#bundle-sales-summary').innerText(),/รวมสินค้าในเซ็ต 3 ชิ้น/);await fs.writeFile(resultDir+'/report-desktop.jpg',await tab.getScreenshot({emit:false}));});
    await tab.playwright.getByRole('button',{name:'ลบออเดอร์และคืนสต็อก',exact:true}).click();await tab.playwright.locator('#tab-inventory-btn').click();await tab.getAXState({emit:false});
    await check('BROWSER-05','Delete restores underlying stock',async()=>{assert.match(await tab.playwright.locator('[data-product-row="a"]').innerText(),/10/);assert.match(await tab.playwright.locator('[data-product-row="b"]').innerText(),/4/);});
    await viewport.set({width:1024,height:768});await tab.playwright.locator('#tab-pos-btn').click();await tab.getAXState({emit:false});
    await check('BROWSER-06','Tablet viewport contains checkout footer',async()=>{const box=await tab.playwright.locator('#cart-footer').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,height:innerHeight,width:innerWidth,scrollWidth:document.documentElement.scrollWidth}));assert.ok(box.bottom<=box.height+1);assert.ok(box.scrollWidth<=box.width);await fs.writeFile(resultDir+'/ipad-layout.jpg',await tab.getScreenshot({emit:false}));return box;});
    await viewport.set({width:390,height:844});await tab.getAXState({emit:false});
    await check('BROWSER-07','Mobile viewport does not overflow horizontally',async()=>{const box=await tab.playwright.locator('body').evaluate(el=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth}));assert.ok(box.scrollWidth<=box.width);await fs.writeFile(resultDir+'/mobile-layout.jpg',await tab.getScreenshot({emit:false}));return box;});
    await viewport.set({width:1024,height:768});await tab.playwright.locator('#tab-inventory-btn').click();await tab.playwright.locator('[data-product-row="set"] td:last-child button').first().click();await tab.getAXState({emit:false});
    const waiting=tab.playwright.waitForEvent('filechooser',{timeout:10000});await tab.playwright.locator('#bundle-image-file').click();await (await waiting).setFiles([coverPath]);await tab.getAXState({emit:false});
    await tab.playwright.locator('#bundle-save').click();await tab.getAXState({emit:false});
    await check('BROWSER-08','Decode/compress/save image and maintain 3:2 preview',async()=>{const image=await tab.playwright.locator('[data-product-row="set"] img').evaluate(el=>({loaded:el.complete&&el.naturalWidth>0,ratio:el.getBoundingClientRect().width/el.getBoundingClientRect().height,bytes:el.getAttribute('src').length}));assert.equal(image.loaded,true);assert.ok(image.bytes<=650000);assert.ok(Math.abs(image.ratio-1.5)<0.02);return image;});
    await tab.playwright.locator('[data-product-row="set"] td:last-child button').first().click();await tab.playwright.locator('#bundle-image-remove').click();await tab.playwright.locator('#bundle-save').click();await tab.getAXState({emit:false});
    await check('BROWSER-09','Remove saved bundle cover',async()=>assert.equal(await tab.playwright.locator('[data-product-row="set"] img').count(),0));
  } finally {await viewport.reset();}
  await fs.writeFile(resultDir+'/browser.json',JSON.stringify({environment:'CUA Chromium; isolated fixture; device-size emulation, not physical iPad/Safari',tests:results},null,2)+'\n');
  return results;
}
