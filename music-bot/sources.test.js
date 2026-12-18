const {test}=require("node:test");
const assert=require("node:assert/strict");
const sources=require("./sources");
const id="testCC00001", url="https://www.youtube.com/watch?v="+id;
const example=()=>({metadata:{identifier:"youtube-"+id,licenseurl:"https://creativecommons.org/publicdomain/zero/1.0/",originalurl:url},
  files:[{name:"Track #1.mp3",source:"original",size:"40000"}]});
test("exact CC0 matching rejects uncertain, restricted, oversized and ambiguous files",()=>{
  assert.equal(sources.select(example(),id).url,"https://archive.org/download/youtube-"+id+"/Track%20%231.mp3");
  for(const change of [
    d=>delete d.metadata.licenseurl,d=>d.metadata.originalurl+="x",d=>d.metadata.identifier+="x",
    d=>d.metadata["access-restricted-item"]="true",d=>d.files.push(d.files[0]),
    d=>d.files[0].name="../secret.mp3",d=>d.files[0].size=200000000,d=>d.files[0].private=true
  ]){const d=example();change(d);assert.equal(sources.select(d,id),undefined)}
});
test("lookup coalesces requests and fails closed on an external redirect",async t=>{
  let n=0;
  t.mock.method(globalThis,"fetch",async()=>{n++;return Response.json(example())});
  const [a,b]=await Promise.all([sources.lookup(url),sources.lookup(url)]);
  assert.equal(n,1);assert.equal(a.provider,"archive");assert.equal(a,b);
  globalThis.fetch=async()=>{n++;return Response.redirect("https://example.org/track")};
  assert.equal(await sources.lookup(url.replace(id,"testCC00002")),undefined);
  assert.equal(n,2);
  assert.ok(sources.status().archive.waitMs>0);
});
function setup(t){
  const starts=[];
  const audio=require("./audio");
  t.mock.method(audio,"audio",(url,off,report,metadata,media)=>{
    starts.push({url,report,media});
    return {r:{volume:{setVolume(){}},playbackDuration:0},close(){}};
  });
  delete require.cache[require.resolve("./session")];
  const db=new(require("node:sqlite").DatabaseSync)(":memory:");
  db.exec("CREATE TABLE rooms(id TEXT PRIMARY KEY,state TEXT NOT NULL)");
  const r=new(require("./session").Session)({guild:{id:"test"}},db);
  Object.defineProperty(r,"count",{value:1});
  r.conn={state:{status:"ready",subscription:{}},destroy(){}};
  r.p.play=()=>{};
  t.mock.method(require("./source-health"),"reserve",()=>0);
  r.s.queue=[{key:"a",url,title:"A"},{key:"b",url:url.replace(id,"testCC00003"),title:"B"}];
  t.after(()=>{r.leave();db.close()});
  return {r,starts};
}
test("YouTube failure hands the original track to Archive, then advances once",async t=>{
  const {r,starts}=setup(t);
  const media={provider:"archive"};
  t.mock.method(sources,"lookup",async()=>media);
  t.mock.method(sources,"cached",()=>media);
  r.next();
  starts[0].report({stderr:"Sign in to confirm you're not a bot"});
  r.finish();
  await Promise.resolve();
  assert.equal(starts[1].media,media);
  assert.equal(r.current.key,"a");
  r.current.r.playbackDuration=9000;
  r.finish();
  assert.equal(r.current.key,"b");
  assert.equal(r.s.history.length,1);
  assert.equal(r.s.history[0].notBefore,undefined);
});
test("stop during lookup never rejoins",async t=>{
  const {r}=setup(t);
  let done;
  t.mock.method(sources,"lookup",()=>new Promise(resolve=>{done=resolve}));
  t.mock.method(sources,"cached",()=>undefined);
  t.mock.method(require("./source-health"),"deferUntil",()=>0);
  r.next();r.current.failed=true;r.finish();
  r.leave(false);done();await Promise.resolve();
  assert.equal(r.conn,null);assert.equal(r.s.queue.length,0);
});
test("a local song can start while YouTube is cooling down",t=>{
  const {r,starts}=setup(t);
  t.mock.method(sources,"library",u=>u===url?{provider:"library"}:undefined);
  t.mock.method(require("./source-health"),"remaining",()=>300000);
  r.next();
  assert.equal(starts[0].media.provider,"library");
  assert.equal(r.current.key,"a");
});
test("unreadable library file falls back to YouTube",t=>{
  const {r,starts}=setup(t);
  t.mock.method(sources,"library",()=>starts.length?undefined:{provider:"library"});
  t.mock.method(require("./source-health"),"deferUntil",()=>0);
  r.next();r.current.failed=true;r.finish();
  assert.equal(starts.length,2);
  assert.equal(r.current.provider,"youtube");
});
