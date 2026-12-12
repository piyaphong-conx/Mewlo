const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { route, permanent, page, publish, url } = require("./sharing");
const { commands } = require("./controls");
function fixture() {
  const r = {
    s: { code: "old", voice: "12", queue: [] },
    room: { id: "1", guild: { name: "test" } },
    save() {},
    act() {
      this.s.code = "new";
    },
  };
  const i = {
    channelId: "1",
    isButton: () => false,
    reply: (x) => x,
    update: (x) => x,
    editReply: (x) => x,
    deferReply: () => {},
    member: { displayName: "a" },
    memberPermissions: { has: () => false },
    appPermissions: { has: () => true },
  };
  return { r, i };
}
test("guide covers every command and fits Discord", () => {
  const pages = Array.from({ length: 6 }, (_, n) => page(n));
  const text = pages.map((p) => p.embeds[0].toJSON().description).join(" ");
  for (const c of commands) assert.ok(text.includes("/" + c.name));
  pages.forEach((p) => p.components.forEach((row) => row.toJSON()));
});
test("guests cannot reset or create panels and confirmation is single use", async () => {
  const { r, i } = fixture();
  for (const commandName of ["panel", "resetlink"])
    assert.match((await route({ ...i, commandName }, r)).content, /สิทธิ์/);
  i.memberPermissions.has = () => true;
  i.commandName = "resetlink";
  const result = await route(i, r);
  i.customId = result.components[0].toJSON().components[0].custom_id;
  i.isButton = () => true;
  await route(i, r);
  assert.equal(r.s.code, "new");
  assert.match((await route(i, r)).content, /หมดอายุ/);
});
test("persistent panel uses fresh links and edits the previous message", async () => {
  const { r, i } = fixture();
  let sent = 0,
    edited = 0;
  r.room.send = async () => ({ id: String(++sent) });
  r.room.messages = { edit: async () => edited++ };
  await publish(r);
  await publish(r);
  assert.equal(sent, 1);
  assert.equal(edited, 1);
  i.customId = permanent(r).components[0].toJSON().components[0].custom_id;
  i.isButton = () => true;
  r.s.code = "changed";
  assert.equal(
    (await route(i, r)).components[0].toJSON().components[0].url,
    url(r),
  );
});
test("QR output is a PNG and channel isolation is enforced", async () => {
  const { r, i } = fixture();
  i.commandName = "qr";
  assert.equal(
    (await route(i, r)).files[0].attachment.toString("ascii", 1, 4),
    "PNG",
  );
  i.channelId = "2";
  assert.match((await route(i, r)).content, /ใช้คำสั่ง/);
});
