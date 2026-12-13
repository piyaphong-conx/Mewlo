const test = require("node:test");
const assert = require("node:assert/strict");
const { commands, panel, list, checkControl } = require("./controls");
const { parse } = require("./audio");
const url = "https://www.youtube.com/watch?v=Jg8YnXJ_kv4";
test("single track, including Mix links", () => {
  assert.equal(parse(url + "&list=RDvg0ihcNtc1s&index=3"), url);
  assert.equal(parse("https://youtu.be/Jg8YnXJ_kv4"), url);
  for (const s of [
    "file:///foo",
    "https://youtube.com.evil.com/?v=Jg8YnXJ_kv4",
    "not a URL",
  ])
    assert.equal(parse(s), undefined);
});
test("unique command names", () =>
  assert.equal(new Set(commands.map((c) => c.name)).size, 29));
test("same room and current buttons only", () => {
  assert.ok(checkControl(null));
  assert.ok(checkControl({ id: "a" }, "b"));
  assert.ok(checkControl({ id: "a" }, "a", "old", "new"));
  assert.equal(checkControl({ id: "a" }, "a", "new", "new"), undefined);
});
test("panel and full queue fit Discord limits", () => {
  const t = { key: "track", title: "ก".repeat(180), url, by: "MAX" };
  for (const paused of [true, false]) {
    const p = panel(t, paused);
    assert.equal(p.embeds[0].toJSON().url, url);
    assert.equal(
      p.components[0].toJSON().components[0].custom_id,
      paused ? "max:track:resume" : "max:track:pause",
    );
  }
  assert.ok(list(Array(30).fill(t), t).length < 2000);
});
