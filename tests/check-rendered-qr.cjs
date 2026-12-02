// Decode the screenshots of the actual browser-rendered payment QR.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const jpeg=require('jpeg-js'),jsQR=require('jsqr');
const dir=path.join(__dirname,'results'), captures=JSON.parse(fs.readFileSync(path.join(dir,'qr-captures.json')));
const original=require('./fixtures/qr-original.json');
const baseline={Math,Date};vm.createContext(baseline);vm.runInContext(Object.values(original.functions).join('\n'),baseline);
function fields(text){const out={};for(let pos=0;pos<text.length;){const key=text.slice(pos,pos+2),n=Number(text.slice(pos+2,pos+4));assert.ok(Number.isInteger(n)&&pos+4+n<=text.length,'Valid TLV field');out[key]=text.slice(pos+4,pos+4+n);pos+=4+n;}return out;}
const tests=[];
for(const capture of captures){
 try{
  const img=jpeg.decode(fs.readFileSync(path.join(dir,capture.file)),{useTArray:true});
  const qr=jsQR(new Uint8ClampedArray(img.data),img.width,img.height);
  assert.ok(qr,'Visible screenshot QR must decode');
  const f=fields(qr.data),receiver=fields(f['29']),reference=f['62']?fields(f['62'])['05']:'';
  assert.equal(receiver['00'],'A000000677010111');
  assert.equal(receiver['01'],'0066'+capture.phone.slice(1));
  assert.equal(f['54'],capture.amount.toFixed(2));assert.equal(f['53'],'764');assert.equal(f['58'],'TH');
  assert.equal(qr.data,baseline.generatePromptPayPayload(capture.phone,capture.amount,reference),'Rendered data must match unchanged original generator');
  tests.push({id:capture.file,status:'PASS',phone:capture.phone,amount:f['54'],currency:f['53'],reference,payload:qr.data,width:img.width,height:img.height});
 }catch(error){tests.push({id:capture.file,status:'FAIL',error:error.message});}
}
if(tests.every(t=>t.status==='PASS'))assert.notEqual(tests[0].payload,tests[1].payload,'Refresh changes reference while recipient/amount stay fixed');
const result={method:'jsQR decoding of actual Chromium screenshot; baseline payload byte comparison; no bank transfer',tests};
fs.writeFileSync(path.join(dir,'qr-scan.json'),JSON.stringify(result,null,2)+'\n');
console.log(tests.map(t=>({id:t.id,status:t.status,amount:t.amount,phone:t.phone,error:t.error})));
if(tests.some(t=>t.status==='FAIL'))process.exitCode=1;
