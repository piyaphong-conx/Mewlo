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
