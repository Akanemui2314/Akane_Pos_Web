const test=require('node:test'),assert=require('node:assert/strict');
const {harness}=require('./fixture.cjs');
function catalog(h,withoutImages){return JSON.parse(h.ctx.doGet({parameter:{action:'catalog',...(withoutImages?{withoutImages:'true'}:{})}}).text).data;}
test('light catalogue omits images, keeps version and canonical stock; full retains images',()=>{
 const h=harness();h.docs.get('onlineInventories/test/products/a').image='data:image/png;base64,TEST';
 const full=catalog(h),light=catalog(h,true),a=full.products.find(p=>p.docId==='a'),slim=light.products.find(p=>p.docId==='a');
 assert.equal(full.imagesIncluded,true);assert.equal(light.imagesIncluded,false);assert.equal(a.image,'data:image/png;base64,TEST');assert.match(a.imageVersion,/^[a-f0-9]{64}$/);assert.equal(slim.imageVersion,a.imageVersion);assert.equal(slim.stock,2);assert.equal('image' in slim,false);
 assert.equal(catalog(h).products.find(p=>p.docId==='a').image,a.image,'light response does not mutate full cache');
});
test('image version changes when image changes, stock-only edit keeps image version',()=>{
 const h=harness(),p=h.docs.get('onlineInventories/test/products/a');p.image='first';
 const first=catalog(h,true).products.find(p=>p.docId==='a');p.stock=9;h.config(h.settings);
 const stock=catalog(h,true).products.find(p=>p.docId==='a');assert.equal(stock.stock,9);assert.equal(stock.imageVersion,first.imageVersion);
 p.image='second';h.config(h.settings);assert.notEqual(catalog(h,true).products.find(p=>p.docId==='a').imageVersion,first.imageVersion);
});
