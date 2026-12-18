const {test}=require("node:test");
const assert=require("node:assert/strict");
test("YouTube cooldown is shared and grows to a bounded 30 minutes",()=>{
 const gate=require("./source-health");
 const now=Date.now();
 assert.equal(gate.block(now)-now,300000);
 assert.equal(require("./source-health").remaining(now),300000);
 assert.equal(gate.block(now+300000)-(now+300000),600000);
 assert.equal(gate.block(now+900000)-(now+900000),1200000);
 assert.equal(gate.block(now+2100000)-(now+2100000),1800000);
 assert.equal(gate.limited("Sign in to confirm you're not a bot"),true);
});
test("source spacing affects rapid starts and success resets escalating backoff",()=>{
 const gate=require("./source-health"), now=Date.now()+7200000;
 assert.equal(gate.reserve(now),0);
 assert.equal(gate.reserve(now+1000),4000);
 assert.equal(gate.reserve(now+5000),0);
 const end=gate.block(now);
 gate.success(end+1);
 assert.equal(gate.block(end+2)-(end+2),300000);
});
test("one denied video does not block other tracks; consecutive distinct denials do",()=>{
 const gate=require("./source-health"),now=Date.now()+14400000;
 gate.success(now);
 assert.equal(gate.note("Sign in to confirm you're not a bot","a",now),0);
 assert.equal(gate.remaining(now),0);
 assert.equal(gate.note("Sign in to confirm you're not a bot","b",now+1000),0);
 assert.equal(gate.reserve(now),0);
 assert.equal(gate.reserve(now+5000),5000);
 assert.equal(gate.note("Sign in to confirm you're not a bot","b",now+10000),0);
 assert.equal(gate.note("Sign in to confirm you're not a bot","d",now+20000),now+320000);
 assert.equal(gate.block(now+21000),now+320000);
 gate.success(now+400000);
 assert.equal(gate.note("Sign in to confirm you're not a bot","c",now+400001),0);
 assert.ok(gate.note("HTTP Error 429","c",now+400002)>now+400002);
});
