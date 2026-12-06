// Execute only inside cua_repl, against the isolated fixture.
export async function testSellerReport({cua,agent,assert,fs,resultDir,url}) {
  const tab=await cua.createBrowserTab('iab',url,{visible:false});
  const viewport=await (await agent.browsers.get('2')).capabilities.get('viewport');
  const results=[];
  try {
    await tab.playwright.getByText('เซ็ต AB',{exact:true}).click();
    await tab.playwright.getByText('อะคริลิก A',{exact:true}).click();
    await tab.playwright.locator('#btn-checkout').click();await tab.playwright.locator('#method-cash').click();
    await tab.playwright.locator('#cash-received').fill('200');await tab.playwright.locator('#cash-received').press('Tab');
    await tab.playwright.locator('#btn-confirm-payment').click();await tab.playwright.locator('#tab-report-btn').click();await tab.getAXState({emit:false});
    assert.match(await tab.playwright.locator('[data-revenue-seller="Akane"]').innerText(),/฿85.00/);
    assert.match(await tab.playwright.locator('[data-revenue-seller="Notton"]').innerText(),/฿45.00/);
    assert.equal(await tab.playwright.locator('#seller-revenue-total').innerText(),'฿130.00');
    results.push({id:'SELLER-UI-01',status:'PASS',description:'Mixed basket: 40 + 45 = 85 for Akane, 45 for Notton; total 130'});
    await tab.playwright.locator('#seller-revenue-body').getByRole('button',{name:'Akane',exact:true}).click();await tab.getAXState({emit:false});
    assert.equal(await tab.playwright.locator('#seller-revenue-dialog').getAttribute('open'),'');
    assert.match(await tab.playwright.locator('#seller-revenue-detail-items').innerText(),/฿45.00/);
    assert.match(await tab.playwright.locator('#seller-revenue-detail-items').innerText(),/฿40.00/);
    await tab.playwright.locator('#seller-revenue-dialog button').click();await tab.getAXState({emit:false});
    assert.equal(await tab.playwright.locator('#seller-revenue-dialog').getAttribute('open'),null);
    assert.equal(await tab.playwright.locator('#rpt-total-orders').innerText(),'1');
    results.push({id:'SELLER-UI-02',status:'PASS',description:'Open/close order breakdown leaves order count unchanged'});
    for(const size of [{width:1024,height:768},{width:390,height:844}]) {
      await viewport.set(size);await tab.getAXState({emit:false});
      const box=await tab.playwright.locator('body').evaluate(el=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth}));
      assert.ok(box.scrollWidth<=box.width);
      await fs.writeFile(resultDir+'/seller-'+size.width+'.jpg',await tab.getScreenshot({emit:false}));
      results.push({id:'SELLER-UI-'+size.width,status:'PASS',description:'Report contained in viewport '+size.width});
    }
    await viewport.reset();await tab.getAXState({emit:false});
    await tab.playwright.getByRole('button',{name:'ลบออเดอร์และคืนสต็อก',exact:true}).click();await tab.getAXState({emit:false});
    assert.equal(await tab.playwright.locator('#seller-revenue-total').innerText(),'฿0.00');
    assert.match(await tab.playwright.locator('#seller-revenue-body').innerText(),/ยังไม่มีข้อมูลการขาย/);
    results.push({id:'SELLER-UI-03',status:'PASS',description:'Deleting fixture sale resets allocated totals'});
  } finally {await viewport.reset();}
  await fs.writeFile(resultDir+'/seller-browser.json',JSON.stringify({environment:'CUA Chromium, isolated mock data, no production writes',tests:results},null,2)+'\n');
  return results;
}
