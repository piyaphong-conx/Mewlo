const {DatabaseSync}=require("node:sqlite");
const fs=require("node:fs");
const db=new DatabaseSync(process.argv[2]||"data/music.sqlite",{readOnly:true});
const rows=db.prepare("SELECT * FROM usage_log ORDER BY time,id").all();
const out=process.argv[3]||"data/usage-history.jsonl";
fs.writeFileSync(out,rows.map(r=>JSON.stringify({...r,detail:JSON.parse(r.detail)})).join("\n"));
console.log(rows.length+" records exported to "+out);
