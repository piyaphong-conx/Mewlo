const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const { Session, fair } = require("./session");
const { Collection } = require("discord.js");
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE rooms(id TEXT PRIMARY KEY,state TEXT NOT NULL)");
  const room = {
    guild: { id: "1", name: "test", channels: { cache: new Collection() } },
  };
  return { db, room, r: new Session(room, db) };
}
test("round robin retains each user order", () => {
  const q = ["A", "A", "A", "B", "B", "C"].map((owner, id) => ({ owner, id }));
  assert.deepEqual(
    fair(q).map((x) => x.id),
    [0, 3, 5, 1, 4, 2],
  );
  assert.deepEqual(
    fair(q, "A").map((x) => x.id),
    [3, 5, 0, 4, 1, 2],
  );
});
test("recovery, isolation, and guest permissions", () => {
  const { db, room, r } = fixture();
  r.act({ id: "a", admin: true, by: "A" }, "tone");
  const saved = new Session(room, db);
  assert.equal(saved.s.queue.length, 1);
  saved.act({ id: "b", by: "A" }, "remove", saved.s.queue[0].key);
  assert.equal(saved.s.queue.length, 0);
  const guest = { id: "b", by: "B" };
  saved.s.queue.push(
    { key: "1", owner: "a", title: "a" },
    { key: "2", owner: "b", title: "b" },
  );
  saved.act(guest, "move", { key: "2", target: "1" });
  assert.equal(saved.s.queue[0].key, "2");
  saved.act(guest, "volume", 45);
  assert.equal(saved.s.volume, 45);
  saved.act(guest, "clear");
  assert.equal(saved.s.queue.length, 0);
  for (const cmd of ["voice", "rotate", "disable", "guest", "tone"])
    assert.equal(saved.act(guest, cmd), "ไม่มีสิทธิ์");
  saved.s.guest = false;
  assert.equal(saved.act(guest, "clear"), "ไม่มีสิทธิ์");
  assert.equal(
    new Session({ guild: { ...room.guild, id: "2" } }, db).s.queue.length,
    0,
  );
});
test("leave after 15 minutes of no listeners", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 100 });
  const { r } = fixture();
  r.conn = { destroy() {}, state: { status: "ready" } };
  r.audience();
  t.mock.timers.tick(899999);
  assert.ok(r.conn);
  t.mock.timers.tick(1);
  assert.equal(r.conn, null);
});
function recoveryFixture(t) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 100 });
  const { r, room, db } = fixture();
  const guild = room.guild;
  guild.client = { user: { id: "bot" } };
  guild.available = true;
  guild.members = { me: { voice: { channelId: "voice" } } };
  r.s.voice = "voice";
  guild.channels.cache.set("voice", {
    id: "voice",
    type: 2,
    members: new Collection([["a", { user: { bot: false } }]]),
  });
  const c = (r.conn = new (require("events").EventEmitter)());
  c.state = { status: "ready", subscription: {} };
  c.attempts = 0;
  c.rejoin = () => {
    c.attempts++;
  };
  c.destroy = () => {
    c.state.status = "destroyed";
  };
  c.change = (next) => {
    const old = c.state;
    c.state = { subscription: {}, ...next };
    c.emit("stateChange", old, c.state);
  };
  r.cancelMonitor = require("./recovery").monitor(r, c);
  r.current = {
    key: "first",
    offset: 10,
    r: { playbackDuration: 2500 },
    close() {},
  };
  r.s.queue.push({ key: "second" });
  return { r, c, db, room };
}
test("temporary outage retries once and retains active track and queue", (t) => {
  const { r, c } = recoveryFixture(t);
  c.change({ status: "disconnected", reason: 1 });
  t.mock.timers.tick(5000);
  assert.equal(c.attempts, 1);
  c.change({ status: "ready" });
  t.mock.timers.tick(60000);
  assert.equal(r.conn, c);
  assert.equal(r.current.key, "first");
  assert.equal(r.s.queue[0].key, "second");
});
test("4014 waits for Discord, never rejoins, stores the playback position", (t) => {
  const { r, c, room, db } = recoveryFixture(t);
  c.change({ status: "disconnected", reason: 0, closeCode: 4014 });
  t.mock.timers.tick(60000);
  assert.equal(c.attempts, 0);
  assert.equal(r.conn, null);
  const restored = new Session(room, db);
  assert.equal(restored.s.queue[0].offset, 12);
  assert.equal(restored.s.queue[1].key, "second");
});
test("bot removal cancels recovery, including incoming audience changes", (t) => {
  const { r, c } = recoveryFixture(t);
  c.change({ status: "connecting" });
  r.voiceUpdate({ channelId: "voice" }, { id: "bot", channelId: null });
  r.audience();
  t.mock.timers.tick(60000);
  assert.equal(c.attempts, 0);
  assert.equal(r.conn, null);
  assert.equal(r.s.queue.length, 2);
});
test("limits retries and never retries after stop", (t) => {
  const { r, c } = recoveryFixture(t);
  c.change({ status: "disconnected", reason: 2 });
  t.mock.timers.tick(5000);
  t.mock.timers.tick(5000);
  t.mock.timers.tick(10000);
  t.mock.timers.tick(15000);
  assert.equal(c.attempts, 3);
  assert.equal(r.conn, null);
  assert.equal(r.s.queue.length, 2);
});
test("manual pause survives transport recovery", (t) => {
  const { r, c } = recoveryFixture(t);
  r.manual = true;
  r.p.unpause = () => assert.fail("unexpected resume");
  c.change({ status: "connecting" });
  c.change({ status: "ready" });
  assert.equal(r.manual, true);
});
test("stop during outage cancels pending reconnect", (t) => {
  const { r, c } = recoveryFixture(t);
  c.change({ status: "disconnected", reason: 2 });
  r.leave(false);
  t.mock.timers.tick(60000);
  assert.equal(c.attempts, 0);
  assert.equal(r.s.queue.length, 0);
});
test("join holds recovered songs until requested, leave keeps queue", () => {
  const { r } = fixture();
  const member = {
    id: "user",
    voice: {
      channel: {
        type: 2,
        id: "vc",
        guild: { members: {} },
        joinable: true,
        permissionsFor: () => ({ has: () => true }),
      },
    },
  };
  let joined = false;
  r.s.queue.push({ key: "saved" });
  r.next = (only) => {
    joined = only;
  };
  r.discord(member, "join");
  assert.equal(joined, true);
  assert.equal(r.hold, true);
  r.conn = {
    joinConfig: { channelId: "vc" },
    state: { status: "ready" },
    destroy() {},
  };
  r.discord(member, "leave");
  assert.equal(r.s.queue[0].key, "saved");
  assert.equal(r.conn, null);
  r.discord(member, "resume");
  assert.equal(r.hold, false);
});
test("voice controls respect active room and support queue positions and volume", () => {
  const { r } = fixture();
  const m = { id: "b", displayName: "B", voice: { channel: { id: "active" } } };
  r.conn = { joinConfig: { channelId: "active" } };
  r.s.queue = [
    { key: "1", owner: "a" },
    { key: "2", owner: "a" },
  ];
  r.discord(m, "move", "2 1");
  assert.equal(r.s.queue[0].key, "2");
  r.discord(m, "volume", "0");
  assert.equal(r.s.volume, 0);
  r.discord(m, "remove", 1);
  assert.equal(r.s.queue.length, 1);
  m.voice.channel.id = "other";
  r.discord(m, "clear");
  assert.equal(r.s.queue.length, 1);
});

test("fifo is the default and new songs always go to the end", () => {
  const { r } = fixture();
  assert.equal(r.s.mode, "fifo");
  assert.equal(r.s.loop, "off");
  r.s.queue.push(
    { key: "loop", owner: "a", title: "loop", seq: 9 },
    { key: "b", owner: "b", title: "b", seq: 2 },
  );
  r.act({ id: "a", admin: true, by: "A" }, "tone");
  assert.deepEqual(
    r.s.queue.map((x) => x.key).slice(0, 2),
    ["loop", "b"],
  );
  assert.equal(r.s.queue[2].url, "!tone");
});

function playFixture() {
  const { r } = fixture();
  const song = (key, owner = "a") => ({
    key,
    title: key,
    url: "https://www.youtube.com/watch?v=" + key.padEnd(11, "x"),
    owner,
    by: owner,
    seq: 1,
  });
  r.current = {
    ...song("now"),
    close() {},
    r: { playbackDuration: 4000 },
  };
  r.s.queue = [song("a"), song("b", "b"), song("c", "c")];
  r.started = [];
  r.next = () => {
    const t = r.s.queue.shift();
    if (t) r.started.push(t.key);
    r.current = t
      ? Object.assign(t, { r: { playbackDuration: 0 }, close() {} })
      : null;
  };
  r.p.stop = () => r.finish();
  return r;
}
test("play now jumps to a queued song, keeps order and mode, guests allowed", () => {
  const r = playFixture();
  r.s.mode = "fifo";
  const guest = { id: "g", by: "G" };
  assert.equal(r.act(guest, "playnow", "c"), "เล่นเลย c");
  assert.deepEqual(r.started, ["c"]);
  assert.deepEqual(
    r.s.queue.map((x) => x.key),
    ["a", "b"],
  );
  assert.equal(r.s.mode, "fifo");
  assert.deepEqual(
    r.s.history.map((x) => x.key),
    ["now"],
  );
  assert.equal(r.act(guest, "playnow", "missing"), "ไม่พบเพลงในคิว");
  r.s.guest = false;
  assert.equal(r.act(guest, "playnow", "a"), "ไม่มีสิทธิ์");
});
test("play now is not trapped by loop one, and matches skip for loop queue", () => {
  for (const loop of ["one", "queue"]) {
    const r = playFixture();
    r.s.loop = loop;
    r.act({ id: "a", admin: true, by: "A" }, "playnow", "b");
    assert.deepEqual(r.started, ["b"], loop);
    assert.deepEqual(
      r.s.queue.map((x) => x.key),
      ["a", "c"],
      loop,
    );
  }
});
test("play now keeps the chosen song first in fair mode", () => {
  const r = playFixture();
  r.s.mode = "fair";
  r.act({ id: "a", admin: true, by: "A" }, "playnow", "a");
  assert.deepEqual(r.started, ["a"]);
  assert.equal(r.s.mode, "fair");
});
test("play now records no history when the current song never played", () => {
  const r = playFixture();
  r.current.r.playbackDuration = 0;
  r.act({ id: "a", admin: true, by: "A" }, "playnow", "b");
  assert.equal(r.s.history.length, 0);
  assert.deepEqual(r.started, ["b"]);
});
test("play now starts the chosen song when nothing is playing, and /playnow uses queue positions", () => {
  const r = playFixture();
  r.current = null;
  r.hold = true;
  r.act({ id: "g", by: "G" }, "playnow", "b");
  assert.equal(r.hold, false);
  assert.deepEqual(r.started, ["b"]);
  assert.deepEqual(
    r.s.queue.map((x) => x.key),
    ["a", "c"],
  );
  const m = { id: "b", displayName: "B", voice: { channel: { id: "vc" } } };
  r.conn = { joinConfig: { channelId: "vc" } };
  r.current = { key: "x", title: "x", url: "u", r: {}, close() {} };
  r.p.stop = () => {};
  assert.equal(r.discord(m, "playnow", "2"), "เล่นเลย c");
  assert.equal(r.s.queue[0].key, "c");
  assert.equal(r.discord(m, "playnow", "9"), "ตรวจเลขลำดับจาก /queue");
});
test("YouTube rate limit keeps failed song and stops draining the queue", async t => {
  const {r,db}=fixture();
  r.s.queue=[{key:"next",title:"next",url:"!tone"}];
  r.current={key:"blocked",title:"blocked",url:"!tone",failed:true,sourceBlocked:true,
    r:{playbackDuration:0},close(){}};
  const until = Date.now()+300000;
  t.mock.method(require("./source-health"), "remaining", () => Math.max(0,until-Date.now()));
  r.finish();
  await r.next();
  assert.equal(r.current,null);
  assert.deepEqual(r.s.queue.map(t=>t.key),["next","blocked"]);
  assert.equal(db.prepare("SELECT count(*) AS n FROM usage_log WHERE kind='playback_end'").get().n,1);
});
test("startup failure retries once without submitting a second link", t => {
  t.mock.timers.enable({apis:["setTimeout","Date"]});
  const {r}=fixture();
  const track={key:"first",title:"first",url:"https://www.youtube.com/watch?v=-6Lha6nNXPQ"};
  r.current={...track,r:{playbackDuration:0},failed:true,close(){}};
  r.finish();
  assert.equal(r.s.queue.length,1);
  assert.equal(r.s.queue[0].startRetry,1);
  let resumed=0;
  r.next=()=>resumed++;
  t.mock.timers.tick(3000);
  assert.equal(resumed,1);
  const retry=r.s.queue.shift();
  r.current={...retry,r:{playbackDuration:0},failed:true,close(){}};
  r.finish();
  assert.equal(r.s.queue.length,0);
});
test("source cooldown schedules continuation and leave cancels it", t => {
  t.mock.timers.enable({apis:["setTimeout","Date"]});
  const {r}=fixture();
  const until = Date.now()+300000;
  t.mock.method(require("./source-health"), "remaining", () => Math.max(0,until-Date.now()));
  r.next();
  assert.ok(!r.nextTimer);
  r.s.queue.push({key:"queued",title:"Queued"});
  r.next();
  let resumed=0;
  r.next=()=>resumed++;
  t.mock.timers.tick(300000);
  assert.equal(resumed,1);
  r.scheduleNext(1000);
  r.leave();
  t.mock.timers.tick(1000);
  assert.equal(resumed,1);
});
test("deferred YouTube video is retained after playable queued tracks", async t => {
  const {r,db}=fixture();
  r.s.queue=[{key:"ready",title:"Ready",url:"https://www.youtube.com/watch?v=Jg8YnXJ_kv4"}];
  const deferredAt=Date.now()+300000;
  r.current={key:"denied",title:"Denied",url:"https://www.youtube.com/watch?v=Be7uzJvscl4",
    failed:true,sourceBlocked:true,notBefore:deferredAt,r:{playbackDuration:0},close(){}};
  r.finish();
  assert.deepEqual(r.s.queue.map(x=>x.key),["ready","denied"]);
  assert.equal(r.s.queue[1].notBefore,deferredAt);
  const saved=JSON.parse(db.prepare("SELECT state FROM rooms").get().state);
  assert.equal(saved.queue[1].notBefore,deferredAt);
});
test("transient websocket loss retries only in the original channel", t => {
  const {r,c} = recoveryFixture(t);
  c.change({status:"disconnected",reason:0,closeCode:1006});
  t.mock.timers.tick(5000);
  assert.equal(c.attempts,1);
  c.change({status:"ready"});
  assert.equal(r.recovering,false);
  assert.equal(r.current.key,"first");
});
test("reuse a title from history and avoid oEmbed for a deferred song", async t => {
  const {r}=fixture();
  let calls=0;
  t.mock.method(globalThis,"fetch",async()=>{ calls++; return {ok:false}; });
  const url="https://www.youtube.com/watch?v=KnownSong01";
  const other="https://www.youtube.com/watch?v=OtherSong02";
  r.s.history=[{url,title:"Known Song"}];
  t.mock.method(require("./source-health"),"deferUntil",u=>u===other?Date.now()+300000:0);
  const user={id:"a",by:"A",admin:true};
  r.act(user,"play",url);
  r.act(user,"play",other);
  assert.equal(r.s.queue[0].title,"Known Song");
  assert.ok(r.s.queue[1].notBefore>Date.now());
  assert.equal(calls,0);
});
test("early EOF recovers once from accumulated playback, then defers with position", async t => {
  const {r,db}=fixture();
  t.mock.method(require("./sources"),"lookup",async()=>undefined);
  const starts=[];
  r.next=()=>starts.push(r.s.queue[0]?.key);
  const track={key:"interrupted",title:"Song",provider:"youtube",duration:231,
    url:"https://www.youtube.com/watch?v=vmjtCLtfzH0",offset:100};
  r.current={...track,r:{playbackDuration:77920},close(){}};
  r.finish();
  assert.equal(r.s.history.length,0);
  assert.equal(r.s.queue[0].offset,177);
  assert.equal(JSON.parse(db.prepare("SELECT state FROM rooms").get().state).queue[0].offset,177);
  assert.equal(r.s.queue[0].resumeAttempt,1);
  r.current={...r.s.queue.shift(),provider:"youtube",failed:true,r:{playbackDuration:10000},close(){}};
  r.finish();
  await Promise.resolve();
  assert.equal(r.s.queue[0].offset,187);
  assert.ok(r.s.queue[0].notBefore>Date.now());
  assert.equal(starts.length,2);
});
test("skip, live streams and natural endings never trigger early EOF recovery", () => {
  for(const details of [{skipped:true,duration:220},{duration:null},{duration:181}]) {
    const {r}=fixture();
    r.current={key:"a",title:"Song",provider:"youtube",url:"a",...details,r:{playbackDuration:179000},close(){}};
    r.finish();
    assert.equal(r.s.queue.length,0);
  }
});
test("empty-room timeout arms playback on return but respects manual pause and leave", t => {
  t.mock.timers.enable({apis:["setTimeout","Date"],now:100});
  for(const mode of ["auto","pause","leave"]) {
    const {r}=fixture();
    let count=0,starts=0;
    Object.defineProperty(r,"count",{get:()=>count});
    r.conn={state:{status:"ready"},destroy(){}};
    r.s.queue.push({key:"queued",title:"Song"});
    r.manual=mode==="pause";
    r.audience();
    t.mock.timers.tick(900000);
    assert.equal(r.conn,null);
    if(mode==="leave") r.leave();
    r.next=()=>starts++;
    count=1;
    r.audience();
    assert.equal(starts,mode==="auto"?1:0);
  }
});
