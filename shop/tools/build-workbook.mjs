import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
const require=createRequire(import.meta.url),C=require('../core.js');
const out=process.argv[2];if(!out)throw Error('Output directory required');await fs.mkdir(out,{recursive:true});
const s=C.settings({sourceEventId:'lpW432fRcV9GZac9RcSg',products:{FjrfD0msX4HSKfH9NJCj:{mode:'preorder',note:'รอบพรีออร์เดอร์ตามจำนวนสั่ง เปิดรับวันที่ 9–12 ธันวาคม 2569 จัดส่งพร้อมสินค้าอื่นในออร์เดอร์',hidden:false}}});
const wb=Workbook.create();
const definitions=[
 ['Orders','ออร์เดอร์รอบเก็บตก ธันวาคม 2569',['Order ID','Received at','Status','Recipient','Social account','Phone','Address','Postal code','Shipping method','Goods (THB)','Shipping (THB)','Total (THB)','Items','Customer note','Slip file ID','QR read','Email status','Tracking','Record JSON']],
 ['Reservations','การจองสต็อก',['Reservation ID','State','Expires at','Record JSON']],
 ['Settings','การตั้งค่าร้าน',['Setting','Value']]
];
for(const [name,title,headers] of definitions){const sh=wb.worksheets.add(name);sh.showGridLines=false;sh.tabColor=name==='Orders'?'#B2375B':'#F3C3D1';const end=String.fromCharCode(65+headers.length);sh.getRange('A1:'+end+'25').format.font={name:'Helvetica Neue',size:10,color:'#4D3B42'};sh.getRange('A1:'+end+'25').format.verticalAlignment='center';sh.getRange('B2').values=[[title]];sh.getRange('B2').format.font={name:'Helvetica Neue',size:14,bold:true,color:'#B2375B'};sh.getRange('B2:'+end+'2').format.borders={bottom:{style:'thin',color:'#F1DCE3'}};sh.getRange('B3').values=[[name]];sh.getRange('B5').write([headers]);sh.getRange('B5:'+end+'5').format={fill:'#FCE9EF',font:{name:'Helvetica Neue',size:10,bold:true,color:'#4D3B42'},horizontalAlignment:'center',verticalAlignment:'center',rowHeight:14};sh.getRange('B6:'+end+'25').format.rowHeight=14;sh.getRange('B:'+end).format.columnWidth=25;sh.getRange('A:A').format.columnWidth=2.83203125;sh.getRange('B:B').format.columnWidth=38;sh.freezePanes.freezeRows(5);sh.freezePanes.freezeColumns(2);
 if(name==='Orders'){sh.getRange('C6:C1000').setNumberFormat('dd/mm/yyyy hh:mm');sh.getRange('G6:G1000').setNumberFormat('@');sh.getRange('I6:I1000').setNumberFormat('@');sh.getRange('K6:M1000').setNumberFormat('"฿"#,##0.00');sh.getRange('N:N').format.columnWidth=45;sh.getRange('H:H').format.columnWidth=45;sh.getRange('D6:D1000').dataValidation={rule:{type:'list',values:['pending','paid','packed','shipped','cancelled']}};sh.getRange('D6:D1000').conditionalFormats.add('containsText',{text:'pending',format:{fill:'#FFF3CF',font:{color:'#725419'}}});}
 if(name==='Reservations')sh.getRange('D6:D1000').setNumberFormat('dd/mm/yyyy hh:mm');
 if(name==='Settings'){sh.getRange('B6:C6').values=[['shopConfig',JSON.stringify(s)]];sh.getRange('B8:C8').values=[['อีเมลแจ้งเตือน','dyzaza077@gmail.com']];sh.getRange('B10:C10').values=[['จัดส่งหลังวันที่ 19 ธันวาคม','ส่งสินค้าทั้งหมดในออร์เดอร์พร้อมกัน']];sh.getRange('B12:C12').values=[['ปรับรายละเอียดหน้าร้าน','แก้ผ่านหน้า Dashboard ผู้ดูแล']];sh.getRange('C:C').format.columnWidth=65;sh.getRange('C6').format.wrapText=true;sh.getRange('B6:C6').format.autofitRows();sh.getRange('B8:C12').format.wrapText=true;sh.getRange('B8:C12').format.rowHeight=28;}
}
wb.recalculate();
for(const [name] of definitions){console.log((await wb.inspect({kind:'table',range:name+'!B2:H6',tableMaxRows:5,tableMaxCols:7,maxChars:1000})).ndjson);const preview=await wb.render({sheetName:name,range:name==='Settings'?'B2:C12':'B2:H8',scale:1.5,format:'png'});await fs.writeFile(out+'/'+name+'.png',new Uint8Array(await preview.arrayBuffer()));}
const errors=await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A',options:{useRegex:true,maxResults:20},maxChars:1500});console.log(errors.ndjson);
const file=await SpreadsheetFile.exportXlsx(wb);await file.save(out+'/leftover-orders.xlsx');
