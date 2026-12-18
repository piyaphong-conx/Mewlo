const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {EventEmitter}=require("node:events"),{PassThrough}=require("node:stream");
test("one playback extractor also supplies metadata and removes its temporary file",t=>{
 const children=[];
 t.mock.method(require("node:child_process"),"spawn",(cmd,args)=>{
  const p=new EventEmitter();p.stdout=new PassThrough();p.stderr=new PassThrough();p.stdin=new PassThrough();p.kill=()=>{};
  children.push({cmd,args,p});return p;
 });
 const {audio}=require("./audio");
 let info;const player=audio("https://www.youtube.com/watch?v=Jg8YnXJ_kv4",0,()=>{},value=>info=value);
 const sources=children.filter(c=>c.cmd==="python");
 assert.equal(sources.length,1);
 const source=sources[0],at=source.args.indexOf("--print-to-file"),file=source.args[at+2];
 fs.writeFileSync(file,JSON.stringify({title:"Test",duration:222,live_status:"not_live"}));
 source.p.stdout.write(Buffer.from([1,2,3]));
 assert.equal(info.duration,222);
 assert.ok(source.args.includes("--no-simulate"));
 player.close();player.r.playStream.destroy();
 assert.equal(fs.existsSync(file),false);
});
