const { VoiceConnectionDisconnectReason: Reason } = require("@discordjs/voice");

// A connection owns its timers. Never rejoin on a stale guild or a removal.
function monitor(session, c) {
  let retry,
    deadline,
    recovering = false,
    passive = false,
    attempts = 0,
    network;
  const active = () => session.conn === c;
  const cancel = () => {
    clearTimeout(retry);
    clearTimeout(deadline);
  };
  function record(event, details = {}) {
    console.log(
      JSON.stringify({
        voice: event,
        guild: session.id,
        channel: session.s.voice,
        at: new Date().toISOString(),
        ...details,
      }),
    );
  }
  function end(reason) {
    if (!active()) return;
    cancel();
    record("leave", { reason });
    session.leave(true, reason);
  }
  function check() {
    if (!active() || c.state.status === "ready") return;
    const guild = session.room.guild;
    const voice = guild.members.me?.voice.channelId;
    if (
      passive ||
      !guild.available ||
      voice !== session.s.voice ||
      session.s.disabled
    )
      return end("ไม่ยืนยันการอยู่ในห้องเดิม จึงไม่เชื่อมต่อซ้ำ");
    if (attempts >= 3 || c.rejoinAttempts >= 3)
      return end("เชื่อมต่อเสียงไม่สำเร็จหลังลองซ้ำ");
    attempts++;
    record("retry", { attempts });
    retry = setTimeout(check, 5000 * attempts);
    try {
      c.rejoin();
    } catch (e) {
      record("error", { code: e.code || e.name });
    }
  }
  function change(old, state) {
    if (!active()) return;
    if (state.networking && network !== state.networking) {
      network = state.networking;
      network.once("close", (code) => {
        if (active()) record("network-close", { code });
      });
    }
    if (old.status === state.status && state.status !== "disconnected") return;
    const reason = Reason[state.reason] || state.reason;
    record("transition", {
      from: old.status,
      to: state.status,
      reason,
      closeCode: state.closeCode,
    });
    if (state.status === "destroyed") return end("การเชื่อมต่อเสียงสิ้นสุด");
    if (state.status === "ready") {
      cancel();
      const restored = recovering;
      recovering = passive = session.recovering = false;
      attempts = 0;
      if (!state.subscription) c.subscribe(session.p);
      if (restored) {
        session.save("เชื่อมต่อเสียงกลับมาแล้ว");
        if (!session.manual && session.count) session.p.unpause();
        if (session.current && session.p.state.status === "buffering")
          session.armLoading();
      }
      session.audience();
      return;
    }
    if (
      old.status !== "ready" &&
      state.status !== "disconnected" &&
      !recovering
    )
      return;
    if (!recovering) {
      recovering = session.recovering = true;
      clearTimeout(session.loading);
      session.p.pause();
      session.save("พักเพื่อกู้การเชื่อมต่อเสียง");
      clearTimeout(deadline);
      deadline = setTimeout(() => end("หมดเวลากู้การเชื่อมต่อเสียง"), 40000);
      retry = setTimeout(check, 5000);
    }
    if (state.status === "disconnected") {
      session.save(
        "เสียงหลุด • " + (reason || "unknown") + " " + (state.closeCode ?? ""),
      );
      if (state.reason === Reason.Manual) return end("ยกเลิกการเชื่อมต่อ");
      // 4014 can also indicate a move. Wait for Discord to restore, never force a join.
      if (state.closeCode === 4014 || (state.reason === Reason.WebSocketClose &&
          ![1001, 1006, 1011, 1012, 1013, 4015].includes(state.closeCode))) {
        passive = true;
        clearTimeout(retry);
        retry = setTimeout(check, 8000);
      }
    }
  }
  c.on("error", (e) => {
    if (active()) record("error", { code: e.code || e.name });
  });
  c.on("stateChange", change);
  deadline = setTimeout(() => end("หมดเวลาเข้าห้องเสียง"), 20000);
  if (["ready", "disconnected"].includes(c.state.status))
    change({ status: "initial" }, c.state);
  return cancel;
}
module.exports = { monitor };
