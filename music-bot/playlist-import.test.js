const {test}=require("node:test"),assert=require("node:assert/strict");
const {EventEmitter}=require("node:events"),{PassThrough}=require("node:stream");
test("Mix extracts 25 while regular playlists retain every item beyond 500",async t=>{
 const children=[];
 t.mock.method(require("node:child_process"),"spawn",(cmd,args)=>{
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();
  child.kill=()=>child.emit("close",1);children.push({child,args});return child;
 });
 const pl=require("./playlists");
 for(const [list,count,expected] of [["RDJg8YnXJ_kv4",30,25],["PLtest",601,601]]){
  const r={id:list,audit(){}},user={id:"test"};
  const j=pl.start(r,user,"https://www.youtube.com/watch?v=Jg8YnXJ_kv4&list="+list);
  assert.equal(pl.start(r,user,"https://www.youtube.com/watch?v=Jg8YnXJ_kv4&list="+list),j);
  assert.ok(pl.start(r,{id:"other"},"https://www.youtube.com/watch?v=Jg8YnXJ_kv4&list="+list).error);
  const {child,args}=children.at(-1);
  assert.equal(args.includes("--playlist-end"),list.startsWith("RD"));
  if(list.startsWith("RD"))assert.equal(args[args.indexOf("--playlist-end")+1],"25");
  for(let i=0;i<count;i++)child.stdout.write(JSON.stringify({id:String(i).padStart(11,"0"),title:"Track "+i})+"\n");
  child.stdout.end();await new Promise(resolve=>setImmediate(resolve));child.emit("close",0);
  assert.equal(j.items.length,expected);assert.equal(j.read,expected);assert.equal(j.done,true);j.cancel();
 }
});
