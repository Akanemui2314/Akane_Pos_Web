// Invoke only inside cua_repl; exports images of the QR the user actually sees.
export async function capturePaymentQRs({cua,assert,fs,resultDir,url}) {
  const tab=await cua.createBrowserTab('iab',url,{visible:false});
  const captures=[];
  await tab.playwright.getByText('เซ็ต AB',{exact:true}).click();
  await tab.playwright.getByText('อะคริลิก A',{exact:true}).click();
  await tab.playwright.locator('#btn-checkout').click();await tab.getAXState({emit:false});
  async function capture(name,phone) {
    const clip=await tab.playwright.locator('#qr-display').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}});
    await fs.writeFile(resultDir+'/'+name+'.jpg',await tab.screenshot({clip}));
    captures.push({file:name+'.jpg',phone,amount:130,label:await tab.playwright.locator('#pmt-acc-name').innerText(),displayAmount:await tab.playwright.locator('#pmt-amount').innerText()});
  }
  await capture('qr-default','0812345678');
  await tab.playwright.locator('#btn-refresh-qr').click();await tab.getAXState({emit:false});await capture('qr-refreshed','0812345678');
  await tab.playwright.locator('#acc-select-dropdown').selectOption('qb');await tab.getAXState({emit:false});await capture('qr-changed-receiver','0898765432');
  for(let i=0;i<5;i++){
    await tab.playwright.locator('#method-cash').click();await tab.getAXState({emit:false});
    assert.equal(await tab.playwright.locator('#cash-payment').isVisible(),true);
    await tab.playwright.locator('#method-promptpay').click();await tab.getAXState({emit:false});
    assert.equal(await tab.playwright.locator('#qr-display').isVisible(),true);
  }
  await capture('qr-back-from-cash','0898765432');
  await fs.writeFile(resultDir+'/qr-payment-fixed.jpg',await tab.getScreenshot({emit:false}));
  await fs.writeFile(resultDir+'/qr-captures.json',JSON.stringify(captures,null,2)+'\n');
  return captures;
}
