const test = require("node:test"),
  assert = require("node:assert/strict");
const pl = require("./playlists"),
  cf = require("./confirmation");
const { Session } = require("./session");
const { Collection } = require("discord.js");
const { list } = require("./controls");
function setup() {
  const db = new (require("node:sqlite").DatabaseSync)(":memory:");
  db.exec("CREATE TABLE rooms(id TEXT PRIMARY KEY,state TEXT NOT NULL)");
  const create = (id) =>
    new Session({ guild: { id, channels: { cache: new Collection() } } }, db);
  return { create, r: create("a") };
}
const user = { by: "Test", id: "1" };
const items = Array.from({ length: 502 }, (_, i) => ({
  title: "เพลงที่ " + i,
  url: "https://www.youtube.com/watch?v=" + String(i).padStart(11, "0"),
}));
test("canonical playlist URLs, Mix seed and selection", () => {
  const mix = pl.source(items[0].url + "&list=RDvg0ihcNtc1s&index=3");
  assert.equal(mix.single, items[0].url);
  assert.equal(mix.limit,25);
  assert.equal(pl.source("https://www.youtube.com/playlist?list=PLabc").limit,null);
  assert.equal(pl.choose(Array.from({length:1500},(_,i)=>i),"1000-1002").length,3);
  assert.equal(
    pl.source("https://music.youtube.com/playlist?list=PLabc").id,
    "PLabc",
  );
  assert.equal(pl.source("https://evil.example/?list=PLabc"), undefined);
  assert.deepEqual(pl.choose(items, "1,3-4"), [items[0], items[2], items[3]]);
  assert.deepEqual(pl.choose(items, "4-1"), []);
});
test("full playlist beyond 500, dedup, pagination, recovery and server-bound playlists", () => {
  const { create, r } = setup();
  pl.enqueue(r, user, [items[0], ...items]);
  assert.equal(r.s.queue.length, 502);
  assert.equal(r.s.queue[499].url, items[499].url);
  assert.match(list(r.s.queue, null, 20), /500\./);
  r.act(user, "saveplaylist", "ชุด A");
  const saved = create("a");
  saved.act(user, "clear");
  saved.act(user, "loadplaylist", "ชุด A");
  assert.equal(saved.s.queue.length, 502);
  assert.deepEqual(pl.library(create("b"), user, "names"), []);
});
test("confirmation bound to identity and queue snapshot, single use", () => {
  const { r } = setup();
  pl.enqueue(r, user, items.slice(0, 15), true);
  assert.equal(r.s.queue.length, 10);
  const id = cf.ask(r, user, "clear").id;
  cf.confirm(r, { id: "2" }, id);
  assert.equal(r.s.queue.length, 10);
  r.s.queue.reverse();
  assert.match(cf.confirm(r, user, id), /คิวเปลี่ยน/);
  const confirm = cf.ask(r, user, "remove", r.s.queue[0].key);
  cf.confirm(r, user, confirm.id);
  cf.confirm(r, user, confirm.id);
  assert.equal(r.s.queue.length, 9);
});
test("repeat and history omit failed tracks, skip breaks repeat", () => {
  const { r } = setup();
  pl.enqueue(r, user, items.slice(0, 2));
  r.act(user, "loop", "one");
  function finish(extra) {
    r.current = {
      ...r.s.queue.shift(),
      close() {},
      r: { playbackDuration: 800 },
      ...extra,
    };
    r.finish();
  }
  finish({});
  assert.equal(r.s.queue[0].url, items[0].url);
  finish({ skipped: true });
  assert.equal(r.s.queue[0].url, items[1].url);
  finish({ failed: true });
  assert.equal(r.s.queue.length, 0);
  assert.equal(r.s.history.length, 2);
});
