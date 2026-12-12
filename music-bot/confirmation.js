const { randomUUID, createHash } = require("node:crypto");
const pending = new Map();
const destructive = (cmd) => ["clear", "remove", "stop"].includes(cmd);
const snapshot = (r) =>
  createHash("sha256")
    .update(JSON.stringify([r.current?.key, r.s.queue.map((t) => t.key)]))
    .digest("hex");
function ask(r, user, cmd, arg, key) {
  if (key && key !== r.current?.key) return { error: "เพลงเปลี่ยนแล้ว" };
  const song =
    cmd === "remove"
      ? user.discord
        ? r.s.queue[Number(arg) - 1]
        : r.s.queue.find((t) => t.key === arg)
      : null;
  if (cmd === "remove" && !song) return { error: "ไม่พบเพลงในคิว" };
  const id = randomUUID();
  pending.set(id, {
    guild: r.id,
    user: user.id,
    cmd,
    arg,
    key,
    state: snapshot(r),
  });
  setTimeout(() => pending.delete(id), 60000).unref();
  return {
    id,
    question: song
      ? "ลบเพลง “" + song.title + "” ออกจากคิวหรือไม่?"
      : (cmd === "stop" ? "หยุดและออกจากห้อง พร้อมล้าง" : "ล้าง") +
        "คิวที่รอ " +
        r.s.queue.length +
        " เพลงหรือไม่?",
  };
}
function confirm(r, user, id, member, cancel = false) {
  const t = pending.get(id);
  if (!t || t.guild !== r.id || t.user !== user.id) return "หมดอายุหรือไม่ใช่ผู้ขอ";
  pending.delete(id);
  if (cancel) return "ยกเลิกแล้ว";
  if (snapshot(r) !== t.state) return "คิวเปลี่ยนแล้ว กรุณาตรวจสอบและยืนยันใหม่";
  return member
    ? r.discord(member, t.cmd, t.arg, t.key)
    : r.act(user, t.cmd, t.arg);
}
module.exports = { ask, confirm, destructive };
