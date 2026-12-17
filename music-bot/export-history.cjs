const {DatabaseSync}=require("node:sqlite");
const fs=require("node:fs");
const db=new DatabaseSync(process.argv[2]||"data/music.sqlite",{readOnly:true});
const out=process.argv[3]||"data/usage-history.jsonl";
const fd=fs.openSync(out,"w",0o600);
let count=0;
const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='usage_log'").get();
try { for(const r of exists ? db.prepare("SELECT * FROM usage_log ORDER BY time,id").iterate() : []) {
  fs.writeSync(fd,JSON.stringify({...r,detail:JSON.parse(r.detail)})+"\n"); count++;
}} finally {fs.closeSync(fd);db.close();}
console.log(count+" records exported");
