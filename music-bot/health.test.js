const {test}=require("node:test"),assert=require("node:assert/strict"),http=require("node:http");
const {webServer}=require("./web");
test("health reports disconnected dependencies as unavailable",async()=>{
 let ready=false;
 const web=webServer(new Map(),true,0,"http://127.0.0.1",()=>({discord:ready,relay:true,database:true}));
 const server=web.server;
 if(!server.listening) await new Promise(r=>server.once("listening",r));
 const request=()=>new Promise((resolve,reject)=>{
  http.get({host:"127.0.0.1",port:server.address().port,path:"/health",headers:{Host:"127.0.0.1"}},r=>{
   let text="";r.on("data",c=>text+=c);r.on("end",()=>resolve({status:r.statusCode,body:JSON.parse(text)}));
  }).on("error",reject);
 });
 try {assert.equal((await request()).status,503);ready=true;assert.equal((await request()).status,200);}
 finally {await new Promise(r=>server.close(r));}
});
