const {run}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const results=path.join(__dirname,'results');fs.mkdirSync(results,{recursive:true});
(async()=>{
 const entries=[];
 const stream=run({files:[path.join(__dirname,'site.test.cjs')],concurrency:1});
 for await(const event of stream){
  if(!['test:pass','test:fail'].includes(event.type))continue;
  const d=event.data;
  if(!/^[A-Z0-9-]+ \|/.test(d.name))continue;
  const entry={id:d.name.split(' | ')[0],name:d.name,status:event.type==='test:pass'?'PASS':'FAIL',durationMs:d.details.duration_ms,error:d.details.error?.cause?.message||d.details.error?.message||null};entries.push(entry);
  console.log(`${entry.status} ${entry.name}`);
 }
 const report={sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../index.html'))).digest('hex'),executedAt:new Date().toISOString(),node:process.version,environment:'Node + JSDOM; atomic in-memory Firestore adapter; no production writes',total:entries.length,passed:entries.filter(x=>x.status==='PASS').length,failed:entries.filter(x=>x.status==='FAIL').length,skipped:0,tests:entries};
 fs.writeFileSync(path.join(results,'latest.json'),JSON.stringify(report,null,2)+'\n');
 const cases=JSON.parse(fs.readFileSync(path.join(results,'cases.json')));
 const lines=['# Test cases — Akane POS','',`Source SHA-256: \`${report.sourceSha256}\``, '', '| ID | Area | Test case / expected behavior | Result | Defect |','|---|---|---|---|---|',...cases.map(c=>`| ${c.id} | ${c.area} | ${c.description.replaceAll('|','\\|')} | ${entries.find(e=>e.id===c.id)?.status||'NOT RUN'} | ${c.defect||''} |`)];
 fs.writeFileSync(path.join(__dirname,'TEST-CASES.md'),lines.join('\n')+'\n');
 console.log(`\n${report.total} tests: ${report.passed} passed; ${report.failed} failed; no production data touched.`);
 if(!report.total||report.failed)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1});
