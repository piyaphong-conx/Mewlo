const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const { Collection } = require("discord.js");
const dur = require("./duration");
const pl = require("./playlists");
const { Session, plain } = require("./session");
const user = { id: "1", by: "T", admin: true };
const url = (n) => "https://www.youtube.com/watch?v=" + String(n).padStart(11, "x");
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE rooms(id TEXT PRIMARY KEY,state TEXT NOT NULL)");
  const room = {
    guild: { id: "1", name: "test", channels: { cache: new Collection() } },
  };
  return { db, room, r: new Session(room, db) };
}
function stub(fn) {
  const old = dur.impl.fetch;
  dur.impl.fetch = fn;
  return () => (dur.impl.fetch = old);
}
const settle = () => new Promise((r) => setTimeout(r, 20));

test("duration parsing: seconds, live and junk", () => {
  assert.equal(dur.clean(214), 214);
  assert.equal(dur.clean("214.4"), 214);
  for (const bad of [null, undefined, "", "NA", 0, -3, NaN, 1e9])
    assert.equal(dur.clean(bad), null);
  assert.equal(dur.parseLine("222|not_live|False"), 222);
  assert.equal(dur.parseLine("NA|is_live|True"), null);
  assert.equal(dur.parseLine("NA|NA|NA"), null);
  assert.equal(dur.parseLine("300|is_live|True"), null);
});

test("manual duration lookup is persisted and reused without redundant queries", async () => {
  const restore = stub(async (u) => (u === url(1) ? 215 : null));
  try {
    const { r } = fixture();
    assert.equal(r.act(user, "play", url(1)), "เพิ่มเพลง " + url(1).slice(-11));
    const t = r.s.queue[0];
    assert.equal(t.duration, undefined, "unknown until the lookup returns");
    await t.metadata;
    await r.measure(t);
    await settle();
    assert.equal(t.duration, 215);
    assert.equal(plain(t).duration, 215);
    assert.equal(JSON.parse(r.db.prepare("SELECT state FROM rooms").get().state).queue[0].duration, 215);
    // re-queue (history / repeat) reuses the known length without asking again
    let asked = 0;
    dur.impl.fetch = async () => (asked++, 99);
    r.act(user, "play", url(1) + "&t=5");
    await settle();
    assert.equal(r.s.queue.at(-1).duration, 215);
    assert.equal(asked, 0);
    // a live stream or failed lookup is null, and is not cached as a length
    r.act(user, "play", url(2));
    dur.impl.fetch = async () => null;
    await settle();
    const live = { url: url(3), key: "l" };
    await r.measure(live);
    assert.equal(live.duration, null);
    assert.equal(dur.known(url(3)), undefined);
  } finally {
    restore();
  }
});

test("playlist import keeps flat-playlist durations and live nulls", () => {
  const { r } = fixture();
  pl.enqueue(r, user, [
    { title: "a", url: url(10), duration: 180 },
    { title: "b", url: url(11), duration: null },
    { title: "c", url: url(12) },
  ]);
  const q = r.s.queue;
  assert.equal(q[0].duration, 180);
  assert.equal(q[1].duration, null);
  assert.equal("duration" in q[2], false, "no duration key when unknown");
  r.act(user, "saveplaylist", "len");
  const loaded = fixture().r;
  const saved = JSON.parse(r.db.prepare("SELECT tracks FROM playlists").get().tracks);
  assert.deepEqual(saved.map((x) => x.duration), [180, null, undefined]);
  assert.equal(loaded.s.queue.length, 0);
});

test("old queued and saved tracks get their length lazily when playback starts", async () => {
  const calls = [];
  const restore = stub(async (u) => (calls.push(u), 187));
  try {
    const { db, room } = fixture();
    // room state written before this feature: no duration anywhere
    const old = { key: "k1", url: url(20), title: "old", owner: "1", by: "T", seq: 1 };
    const state = { code: "c", queue: [old], history: [], events: [], seq: 1, volume: 50, mode: "fifo" };
    db.prepare("INSERT OR REPLACE INTO rooms VALUES(?,?)").run("1", JSON.stringify(state));
    const r = new Session(room, db);
    assert.equal(r.s.queue[0].duration, undefined);
    assert.deepEqual(calls, [], "nothing is fetched while it only sits in the queue");
    let broadcasts = 0;
    r.changed = () => broadcasts++;
    const t = r.s.queue.shift();
    r.current = Object.assign(t, { r: { playbackDuration: 0 }, close() {} });
    assert.equal(await r.measure(t), true);
    assert.equal(t.duration, 187);
    assert.deepEqual(calls, [url(20)]);
    assert.equal(broadcasts, 1, "one state broadcast for the fill");
    assert.equal(await r.measure(t), false, "already known: no second lookup");
    assert.equal(calls.length, 1);
  } finally {
    restore();
  }
});

test("elapsed uses the audio resource playbackDuration and offset, paused stays put", () => {
  const { r } = fixture();
  assert.equal(r.positionMs(), 0);
  r.current = { url: url(30), key: "p", offset: 60, r: { playbackDuration: 4321 } };
  assert.equal(r.positionMs(), 64321);
  assert.equal(r.position(), 64);
  // a paused player stops advancing playbackDuration, so the exposed value is stable
  const first = r.positionMs();
  assert.equal(r.positionMs(), first);
  r.current.r.playbackDuration = 5000;
  assert.equal(r.positionMs(), 65000);
  // resumed-after-leave tracks keep their whole seconds as the offset
  r.current.duration = 215;
  r.s.queue = [];
  r.p.stop = () => {};
  const saved = JSON.parse(JSON.stringify({ ...plain(r.current), offset: r.position() }));
  assert.equal(saved.offset, 65);
  assert.equal(saved.duration, 215);
  r.current = { url: url(31), key: "q", r: {} };
  assert.equal(r.positionMs(), 0, "resource without playback data is zero, not NaN");
});
test("concurrent length lookups for one URL share one extraction",async()=>{
 let calls=0;
 const restore=stub(async()=>{calls++;await settle();return 200});
 try{
  const a={url:url(987)},b={url:url(987)};
  await Promise.all([dur.fill(a),dur.fill(b)]);
  assert.equal(calls,1);assert.equal(a.duration,200);assert.equal(b.duration,200);
 }finally{restore()}
});
