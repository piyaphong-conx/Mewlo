const {test}=require("node:test"),assert=require("node:assert/strict");
test("repeated and concurrent song title requests share a cached response",async t=>{
 let calls=0;
 t.mock.method(globalThis,"fetch",async()=>{calls++;return {ok:true,json:async()=>({title:"Cached Song"})}});
 const {title}=require("./controls");
 const a={url:"https://www.youtube.com/watch?v=TESTcache01"},b={...a};
 await Promise.all([title(a),title(b)]);
 await title({...a});
 assert.equal(calls,1);assert.equal(a.title,"Cached Song");assert.equal(b.title,"Cached Song");
});
