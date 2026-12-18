const {test} = require("node:test");
const assert = require("node:assert/strict");
const {DatabaseSync} = require("node:sqlite");

test("one Mix import resumes after a shared pause, retaining rejected videos", async t => {
  t.mock.timers.enable({apis:["setTimeout","Date"], now:10000000});
  t.mock.method(require("./sources"),"lookup",async()=>undefined);
  const starts = [];
  t.mock.method(require("./audio"), "audio", (url, offset, report, metadata) => {
    starts.push({url,report,metadata});
    return {r:{volume:{setVolume(){}}, playbackDuration:0},close(){}};
  });
  const {Session} = require("./session");
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE rooms(id TEXT PRIMARY KEY,state TEXT NOT NULL)");
  const r = new Session({guild:{id:"test"}},db);
  Object.defineProperty(r,"count",{value:1});
  r.conn = {state:{status:"ready",subscription:{}}};
  r.p.play = () => {};
  const items = Array.from({length:25},(_,i)=>({
    title:"Track "+i, url:"https://www.youtube.com/watch?v="+String(i).padStart(11,"0")
  }));
  require("./playlists").enqueue(r,{id:"test",by:"test"},items);
  for (let i=0;i<3;i++) {
    assert.equal(starts[i].url,items[i].url);
    starts[i].report({stderr:"Sign in to confirm you're not a bot"});
    r.finish();
    await Promise.resolve();
    if(i<2) t.mock.timers.tick(10000);
  }
  t.mock.timers.tick(299999);
  assert.equal(starts.length,3);
  assert.equal(r.s.queue.length,25);
  t.mock.timers.tick(1);
  assert.equal(starts[3].url,items[3].url);
  starts[3].metadata({title:"OK",duration:15});
  r.current.r.playbackDuration = 15000;
  t.mock.timers.tick(15000);
  r.finish();
  assert.equal(starts[4].url,items[4].url);
  assert.equal(r.s.history[0].url,items[3].url);
  assert.deepEqual(r.s.queue.slice(-3).map(x=>x.url),items.slice(0,3).map(x=>x.url));
  db.close();
});
