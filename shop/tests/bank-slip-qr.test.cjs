const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),C=require('../core.js');
// Published bank example: https://github.com/nuttakulsv/promptpay-slip-parser#payload-format
const PUBLISHED='004100060000010103014022000111222233344ABCD125102TH910417DF';
// Independent CRC oracle: table-driven CCITT-FALSE over ASCII bytes, check value 29B1.
const table=Array.from({length:256},(_,i)=>{let x=i<<8;for(let n=0;n<8;n++)x=x&0x8000?(x<<1)^0x1021:x<<1;return x&0xffff;});
function checksum(s){let x=0xffff;for(const b of Buffer.from(s,'ascii'))x=((x<<8)^table[((x>>>8)^b)&255])&0xffff;return x;}
const field=(id,s)=>id+String(s.length).padStart(2,'0')+s;
const nested=(bank='014',ref='SYNTHETIC-TEST',api='000001')=>field('00',api)+field('01',bank)+field('02',ref);
function signed(unsigned,length=4){const prefix=unsigned+'91'+String(length).padStart(2,'0'),crc=checksum(prefix).toString(16).toUpperCase().padStart(length,'0');assert.ok(crc.length<=length);return prefix+crc;}
const payload=(bank='014',ref='SYNTHETIC-TEST')=>signed(field('00',nested(bank,ref))+field('51','TH'));
function rejected(raw,core=C){assert.throws(()=>core.parseBankSlipQr(raw),e=>e.code==='SLIP_QR'&&/สลิป/.test(e.message));}
test('published bank mini-QR parses bank/reference only and matches an independent CRC oracle',()=>{assert.equal(checksum('123456789'),0x29b1);assert.equal(C.crc16('123456789'),'29B1');assert.equal(checksum(PUBLISHED.slice(0,-4)),0x17df);assert.deepEqual(C.parseBankSlipQr(PUBLISHED),{sendingBank:'014',transRef:'00111222233344ABCD12'});assert.deepEqual(Object.keys(C.parseBankSlipQr(PUBLISHED)).sort(),['sendingBank','transRef']);});
test('declared CRC lengths one through four compare the numeric padded checksum accurately',()=>{
 // Generated independently using Python binascii.crc_hqx(payload, 0xffff).
 const cases=[['0031000600000101030140210SAMPLE16985102TH9101A',1,0x000a],['0030000600000101030140209SAMPLE1605102TH91020D',2,0x000d],['0029000600000101030140208SAMPLE145102TH91032FF',3,0x02ff],[PUBLISHED,4,0x17df]];
 for(const [raw,length,value] of cases){assert.equal(checksum(raw.slice(0,-length)),value);assert.equal(C.parseBankSlipQr(raw).sendingBank,'014');assert.equal(C.parseBankSlipQr(raw.slice(0,-length)+raw.slice(-length).toLowerCase()).sendingBank,'014');}
 rejected('0029000600000101030140208SAMPLE145102TH91042FF');
});
test('all three digit bank codes except 000 are supported without a stale allowlist',()=>{for(const bank of ['001','004','006','014','088','999'])assert.equal(C.parseBankSlipQr(payload(bank)).sendingBank,bank);for(const bank of ['000','14','0014','ABC'])rejected(payload(bank));});
test('transaction references preserve ASCII letters/digits/specials and enforce one to twenty-five characters',()=>{for(const ref of ['0','001122','ABCDabc-_.:/+!@#$%^&*()[]','x'.repeat(25)])assert.equal(C.parseBankSlipQr(payload('014',ref)).transRef,ref);rejected(payload('014',''));rejected(payload('014','x'.repeat(26)));});
test('tampered reference, country or checksum cannot pass CRC and recomputed invalid country still rejects',()=>{rejected(PUBLISHED.replace('ABCD','ABCE'));rejected(PUBLISHED.slice(0,-1)+'0');rejected(PUBLISHED.replace('TH','US'));rejected(signed(field('00',nested())+field('51','US')));});
test('payment QR, wallet markers, URLs, arbitrary decoded text and official incomplete legacy example reject',()=>{
 // Official SCB sample omits required API/bank and is not a complete positive vector:
 // https://developer.scb/assets/documents/documentation/qr-payment/extracting-data-from-mini-qr.pdf
 for(const raw of [C.promptpay('0812345678',15000,'TEST'),'00020101021229370016A0000006770101110113006681234567853037645802TH5406150.00630466EF','https://example.test/slip','SANDBOX-QR-READ-ONLY-NO-TRANSFER-20261209','002702232019062543mc8k3ykZbndfi5102TH910377E',signed(field('00',field('00','01')+field('01','01')+field('02','P2P')+field('03','wallet-ref'))),signed(field('00',nested())+field('51','TH')+field('63','1234'))])rejected(raw);
});
test('missing required nested fields, incorrect API, missing country and missing CRC reject',()=>{
 for(const value of [field('01','014')+field('02','ref'),field('00','000001')+field('02','ref'),field('00','000001')+field('01','014'),nested('014','ref','000002')])rejected(signed(field('00',value)+field('51','TH')));
 rejected(signed(field('00',nested())));rejected(field('00',nested())+field('51','TH'));
});
test('duplicate tags at either level, root ordering and CRC ordering reject even with recomputed checksum',()=>{
 const api=field('00','000001'),bank=field('01','014'),ref=field('02','ref');
 for(const value of [api+api+bank+ref,api+bank+bank+ref,api+bank+ref+ref])rejected(signed(field('00',value)+field('51','TH')));
 const root=field('00',nested()),country=field('51','TH');for(const unsigned of [root+root+country,root+country+country,root+country+'9104ABCD',country+root])rejected(signed(unsigned));rejected(PUBLISHED+field('99','X'));
});
test('truncated TLV, declared overrun, nondigit header/length, trailing junk and controls fail closed',()=>{
 for(const raw of [PUBLISHED.slice(0,-1),PUBLISHED+'0',PUBLISHED+'junk',PUBLISHED.replace('0041','0099'),PUBLISHED.replace('0041','00A1'),PUBLISHED.replace('0041','XX41'),' '+PUBLISHED,PUBLISHED+' ',PUBLISHED+'\n',PUBLISHED+'\0',PUBLISHED+'ไทย',null,undefined,123,{toString:()=>PUBLISHED}])rejected(raw);
 for(const value of [nested()+'0',nested()+'ZZ00',nested()+'0302A',field('00','000001')+field('01','014')+'0299ref'])rejected(signed(field('00',value)+field('51','TH')));
});
test('browser and backend shared rules remain byte-identical and parse the same payloads',()=>{const front=fs.readFileSync(path.join(__dirname,'../core.js'),'utf8'),backend=fs.readFileSync(path.join(__dirname,'../backend/Core.gs'),'utf8');assert.equal(front,backend);const context=vm.createContext({});vm.runInContext(backend,context);assert.equal(context.ShopCore.parseBankSlipQr(PUBLISHED).transRef,'00111222233344ABCD12');rejected('arbitrary text',context.ShopCore);});
