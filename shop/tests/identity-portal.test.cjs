const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../backend/identity-portal');
test('identity portal requests only Google identity/email, not Drive, Sheets or mail access',()=>{const manifest=JSON.parse(fs.readFileSync(path.join(root,'appsscript.json'),'utf8'));assert.deepEqual(manifest.oauthScopes,['openid','https://www.googleapis.com/auth/userinfo.email']);});
test('identity portal permits the two named admins and refuses everyone else before issuing token',()=>{
 for(const email of ['dyzaza077@gmail.com','tkparisa@gmail.com','','other@gmail.com']){
  let calls=0;const ctx={Session:{getActiveUser:()=>({getEmail:()=>email})},ScriptApp:{getIdentityToken:()=>{calls++;return 'header.payload.signature';}},HtmlService:{createHtmlOutput:html=>({html,setTitle(){return this;}})}};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'Code.gs'),'utf8'),ctx);const r=ctx.doGet();
  if(email&&email!=='other@gmail.com'){assert.equal(calls,1);assert.ok(r.html.includes('admin.html#identity=header.payload.signature'));assert.ok(r.html.includes('name="referrer" content="no-referrer"'));}else{assert.equal(calls,0);assert.equal(r.html.includes('#identity='),false);}
 }
});
