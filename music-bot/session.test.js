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
  saved.act({ id: "b", by: "A" }, "clear");
  assert.equal(saved.s.queue.length, 1);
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
