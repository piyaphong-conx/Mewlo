const sources = require("./sources");
const sourceHealth = require("./source-health");
const pl = require("./playlists");
const v = require("@discordjs/voice");
const { randomUUID } = require("node:crypto");
const { parse, audio } = require("./audio");
const dur = require("./duration");
const {
  title,
  panel,
  list,
  descriptions,
  checkControl,
} = require("./controls");
const log = (e) => console.error(e.code || e.name);
function fair(q, last) {
  const groups = new Map();
  for (const t of q) {
    if (!groups.has(t.owner)) groups.set(t.owner, []);
    groups.get(t.owner).push(t);
  }
  const keys = [...groups.keys()].filter((k) => k !== last);
  if (groups.has(last)) keys.push(last);
  const result = [];
  while (result.length < q.length)
    for (const k of keys) {
      const t = groups.get(k).shift();
      if (t) result.push(t);
    }
  return result;
}
function plain(t) {
  if (t) {
    const { key, title, url, owner, by, offset = 0, seq, duration, notBefore } = t;
    return duration === undefined
      ? { key, title, url, owner, by, offset, seq, ...(notBefore ? {notBefore} : {}) }
      : { key, title, url, owner, by, offset, seq, duration, ...(notBefore ? {notBefore} : {}) };
  }
}
class Session {
  constructor(room, db, changed = () => {}) {
    this.room = room;
    this.db = db;
    this.changed = changed;
    this.id = room.guild.id;
    db.exec("CREATE TABLE IF NOT EXISTS usage_log(id INTEGER PRIMARY KEY, time INTEGER NOT NULL, room TEXT NOT NULL, kind TEXT NOT NULL, detail TEXT NOT NULL); CREATE INDEX IF NOT EXISTS usage_time ON usage_log(time)");

    const row = db.prepare("SELECT state FROM rooms WHERE id=?").get(this.id);
    // reuse lengths already stored in this room (for re-queueing from history)
    try {
      const old = row ? JSON.parse(row.state) : {};
      for (const t of [...(old.queue || []), ...(old.history || [])])
        if (Number.isFinite(t.duration)) dur.remember(t.url, t.duration);
    } catch {}
    this.s = row
      ? JSON.parse(row.state)
      : {
          code: randomUUID(),
          queue: [],
          history: [],
          events: [],
          mode: "fifo",
          loop: "off",
          seq: 0,
          volume: 80,
          guest: true,
        };
    this.p = v.createAudioPlayer();
    this.p.on("playing", () => {
      clearTimeout(this.loading);
      if (this.emptySince || this.recovering || this.manual) {
        this.p.pause();
        return;
      }
      this.save();
      this.post();
      sources.prepare(this.s.queue[0]);
    });
    this.p.on("error", (e) => {
      if (this.current) this.current.failed = true;
      this.audit("player_error", {message: e.message, code: e.code});
      log(e);
    });
    this.p.on("idle", () => this.finish());
    this.save();
  }
  get channels() {
    return [...this.room.guild.channels.cache.values()].filter(
      (c) => c.type === 2,
    );
  }
  get channel() {
    return this.channels.find((c) => c.id === this.s.voice);
  }
  get count() {
    return this.channel?.members.filter((m) => !m.user.bot).size || 0;
  }
  position() {
    return Math.floor(this.positionMs() / 1000);
  }
  // elapsed audio in ms: where this play started plus what the audio resource
  // really played (playbackDuration does not advance while paused)
  positionMs() {
    return (
      (this.current?.offset || 0) * 1000 +
      Math.max(0, Math.floor(this.current?.r?.playbackDuration || 0))
    );
  }
  // fill in a missing length in the background, then tell the web page
  measure(t) {
    if (!t || t.duration !== undefined) return Promise.resolve(false);
    return dur.fill(t).then((changed) => {
      if (changed) this.save();
      return changed;
    });
  }
  audit(kind, detail) {
    this.db.prepare("INSERT INTO usage_log(time,room,kind,detail) VALUES(?,?,?,?)")
      .run(Date.now(), this.id, kind, JSON.stringify(detail));
  }
  save(action, by = "ระบบ") {
    if (action) this.audit("action", {action, by});
    if (action)
      this.s.events = [
        { action, by, time: Date.now() },
        ...this.s.events,
      ].slice(0, 250);
    const state = {
      ...this.s,
      queue: this.current
        ? [
            { ...plain(this.current), offset: this.position() },
            ...this.s.queue.map(plain),
          ]
        : this.s.queue.map(plain),
    };
    this.db
      .prepare("INSERT OR REPLACE INTO rooms VALUES(?,?)")
      .run(this.id, JSON.stringify(state));
    this.changed();
  }
  order() {
    const q = this.s.queue;
    if (this.s.mode === "fair")
      this.s.queue = fair(q, this.current?.owner || this.s.last);
  }
  async post() {
    const t = this.current;
    if (!t || t.sent) return;
    t.sent = true;
    await t.metadata;
    if (t !== this.current) return;
    const msg = await this.room
      .send(panel(t, this.p.state.status === "paused"))
      .catch(log);
    if (t === this.current) t.message = msg;
    else msg?.edit({ components: [] }).catch(log);
  }
  retire(t) {
    t.message
      ?.edit({ components: [], embeds: [], content: "จบการเล่น • " + t.title })
      .catch(log);
    t.close();
  }
  finish() {
    const t = this.current;
    if (!t) return;
    this.current = null;
    clearTimeout(this.loading);
    this.retire(t);
    const played = t.r.playbackDuration || 0;
    const position = (t.offset || 0) + played / 1000;
    const remaining = t.duration - position;
    const interrupted = !t.skipped && !t.sourceBlocked && t.provider === "youtube" &&
      played > 0 && Number.isFinite(t.duration) && remaining > 5;
    if (interrupted) {
      t.failed = true;
      this.audit("early_end", {track:t.key,position,duration:t.duration,attempt:t.resumeAttempt || 0});
    }
    this.audit("playback_end", {...plain(t), failed: !!t.failed, skipped: !!t.skipped, playedMs: t.r.playbackDuration || 0});
    this.s.last = t.owner;
    const ok = t.r.playbackDuration && !t.failed;
    if (!t.skipped && t.provider) {
      sources.result(t.provider,t.url,!!ok);
      this.audit("source_result",{track:t.key,provider:t.provider,playedMs:t.r.playbackDuration,ok:!!ok});
    }
    if (ok) delete t.notBefore;
    if (ok)
      this.s.history = [
        { ...plain(t), at: Date.now() },
        ...this.s.history,
      ].slice(0, 80);
    const repeat =
      ok && t.url !== "!tone" && !t.skipped;
    const copy = () => ({
      ...plain(t),
      key: randomUUID(),
      seq: ++this.s.seq,
      offset: 0,
    });
    if (repeat && this.s.loop === "queue") this.s.queue.push(copy());
    this.order();
    if (repeat && this.s.loop === "one") this.s.queue.unshift(copy());
    if (this.jump) {
      // "เล่นเลย": keep the chosen song first even if fair mode re-sorted the queue
      const i = this.s.queue.findIndex((x) => x.key === this.jump);
      this.jump = null;
      if (i > 0) this.s.queue.unshift(...this.s.queue.splice(i, 1));
    }
    if (!ok && !t.skipped && t.provider === "library") {
      this.s.queue.unshift(plain(t));
      this.save("ไฟล์ในคลังเล่นไม่ได้ • เปลี่ยนแหล่งเสียง");
      this.next();
      return;
    }
    if (!ok && !t.skipped && t.provider === "youtube") {
      const item = plain(t);
      if (interrupted) {
        item.offset = Math.floor(position);
        if (!t.resumeAttempt) {
          item.resumeAttempt = 1;
          item.startRetry = 1;
          this.s.queue.unshift(item);
          this.retryAt = Date.now()+3000;
          this.save("เสียงขาด • ลองเล่นต่อจากวินาทีที่ " + item.offset);
          this.next();
          return;
        }
      }
      if (!t.sourceBlocked && !t.startRetry && !t.r.playbackDuration) item.startRetry=1;
      else item.notBefore ||= Date.now()+300000;
      this.s.queue.unshift(item);
      this.lookup = item;
      this.save("กำลังหาเสียงสำรอง • " + t.title);
      sources.lookup(t.url).then(media => {
        if (this.lookup !== item) return;
        this.lookup = null;
        const index=this.s.queue.indexOf(item);
        if(index>=0) {
          this.audit("backup_lookup",{track:t.key,matched:!!media});
          if(media) item.useArchive=true;
          else if(item.notBefore) this.s.queue.push(...this.s.queue.splice(index,1));
          else this.retryAt=Date.now()+3000;
          this.save(media ? "พบเสียงสำรอง • "+t.title : "ไม่พบเสียงสำรอง • "+t.title);
        }
        this.next();
      });
      return;
    }
    if (!ok && !t.skipped && t.provider === "archive") {
      t.sourceBlocked=true;
      t.notBefore ||= Date.now()+300000;
    }
    if (t.sourceBlocked) {
      this.s.queue.push(plain(t));
    } else if (!ok && !t.r.playbackDuration && !t.skipped && t.url !== "!tone" && !t.startRetry) {
      this.s.queue.unshift({...plain(t), startRetry: 1});
      this.retryAt = Date.now() + 3000;
      this.save("เปิดเพลงไม่สำเร็จ • ลองเพลงเดิมอีกครั้งใน 3 วินาที");
    }
    this.save((ok ? "จบเพลง " : "เปิดไม่ได้ ") + t.title);
    this.next();
  }
  leave(keep = true, reason = "") {
    clearTimeout(this.nextTimer);
    this.nextTimer = null;
    this.lookup = null;
    this.retryAt = 0;
    this.cancelMonitor?.();
    this.cancelMonitor = null;
    this.recovering = false;
    this.waiting = false;
    clearTimeout(this.loading);
    clearTimeout(this.emptyTimer);
    this.emptySince = null;
    this.manual = false;
    if (this.current) {
      const t = this.current;
      if (keep) this.s.queue.unshift({ ...plain(t), offset: this.position() });
      this.current = null;
      this.retire(t);
    }
    if (!keep) this.s.queue = [];
    this.p.stop(true);
    const c = this.conn;
    this.conn = null;
    if (c && c.state.status !== "destroyed") c.destroy();
    this.save(keep ? (reason || "ออกจากห้อง") + " • เก็บคิวไว้" : "หยุดและล้างคิว");
  }
  voiceUpdate(old, now) {
    if (this.conn && now.id === this.room.guild.client.user.id) {
      if (!now.channelId && old.channelId) {
        this.leave(true, "Discord แจ้งว่าบอตออกจากห้อง • ไม่กลับเข้าเอง");
        return;
      }
      if (now.channelId && now.channelId !== this.s.voice) {
        this.s.voice = now.channelId;
        this.save("Discord ย้ายห้องเสียง");
      }
    }
    this.audience();
  }
  audience() {
    if (!this.conn) {
      if (this.waiting && this.count) this.next();
      return;
    }
    if (!this.count) {
      if (!this.emptySince) {
        this.emptySince = Date.now();
        this.p.pause();
        this.emptyTimer = setTimeout(() => {
          if (!this.count) {
            const resumeOnReturn = !this.manual && !this.hold && !this.s.disabled &&
              !!(this.current || this.s.queue.length);
            this.leave(true, "ไม่มีผู้ฟังครบ 15 นาที");
            if (resumeOnReturn) {
              this.waiting = true;
              this.save("รอผู้ฟังกลับเข้าห้องเดิมเพื่อเล่นคิวต่อ");
            }
          }
        }, 900000);
        this.save("พักอัตโนมัติ • ไม่มีผู้ฟัง");
      }
      return;
    }
    if (this.emptySince) {
      this.emptySince = null;
      clearTimeout(this.emptyTimer);
      if (!this.manual && !this.recovering) this.p.unpause();
      this.save("ผู้ฟังกลับมาแล้ว");
    }
    this.next();
  }
  scheduleNext(delay) {
    clearTimeout(this.nextTimer);
    this.nextTimer = setTimeout(() => {
      this.nextTimer = null;
      this.retryAt = 0;
      this.next();
    }, delay);
    this.nextTimer.unref?.();
  }
  async next(joinOnly = false) {
    if(this.lookup && !joinOnly) return;
    const cooldown=sourceHealth.remaining();
    const backup = track => sources.library(track.url) ||
      ((track.useArchive || cooldown || track.notBefore>Date.now() || sourceHealth.deferUntil(track.url)) && sources.cached(track.url));
    const blocked = cooldown && !this.s.queue.some(backup);
    if (blocked && !joinOnly && !this.current && !this.hold && !this.s.disabled && this.count) {
      const item = this.s.queue.find(t=>sources.configured(t.url));
      if (item) {
        this.lookup = item;
        this.save();
        sources.lookup(item.url).then(() => {
          if(this.lookup !== item) return;
          this.lookup = null;
          this.save();
          this.next();
        });
        return;
      }
    }
    const wait = Math.max(blocked ? cooldown : 0, (this.retryAt || 0) - Date.now());
    if (!joinOnly && wait > 0 && !this.current && !this.hold && this.s.queue.length && !this.s.disabled) {
      this.scheduleNext(wait);
      return;
    }
    if (
      this.s.disabled ||
      this.current ||
      (!joinOnly && (this.hold || !this.s.queue.length)) ||
      this.emptySince
    )
      return;
    this.waiting = !joinOnly && !this.count;
    if (this.waiting) return;
    if (!this.conn) {
      let c;
      try {
        c = this.conn = v.joinVoiceChannel({
          channelId: this.s.voice,
          guildId: this.id,
          adapterCreator: this.room.guild.voiceAdapterCreator,
        });
        this.cancelMonitor = require("./recovery").monitor(this, c);
      } catch (e) {
        log(e);
        if (!c || c === this.conn) {
          this.leave();
          this.save("เชื่อมต่อห้องเสียงไม่ได้");
        }
      }
      return;
    }
    if (this.conn.state.status !== "ready" || !this.conn.state.subscription)
      return;
    if (joinOnly || !this.s.queue.length) return;
    const readyAt = track => backup(track) ? 0 : Math.max(track.notBefore || 0,
      sourceHealth.deferUntil(track.url), cooldown ? Date.now()+cooldown : 0);
    const index = this.s.queue.findIndex(track => readyAt(track) <= Date.now());
    if (index < 0) {
      this.scheduleNext(Math.max(1, Math.min(...this.s.queue.map(readyAt)) - Date.now()));
      return;
    }
    const media=backup(this.s.queue[index]) || undefined;
    const spacing = media || this.s.queue[index]?.url === "!tone" ? 0 : sourceHealth.reserve();
    if (spacing > 0) {
      this.scheduleNext(spacing);
      return;
    }
    const [t] = this.s.queue.splice(index, 1);
    clearTimeout(this.nextTimer);
    this.nextTimer=null;
    if(!media) delete t.notBefore;
    t.provider=media?.provider || (t.url==="!tone" ? null : "youtube");
    this.audit("source_start",{track:t.key,provider:t.provider});
    this.current = Object.assign(t, audio(t.url, t.offset || 0, detail => {
      t.failed = true;
      if (!media && sourceHealth.limited(detail.stderr)) {
        const until = sourceHealth.note(detail.stderr, t.url);
        t.notBefore = Date.now() + 300000;
        this.audit("source_cooldown", {until: until || t.notBefore, shared: !!until, track: t.key});
        t.sourceBlocked = true;
        this.save(until ? "พักคำขอ YouTube ทุกห้อง • ตรวจแหล่งสำรอง" :
          "YouTube ปฏิเสธเพลงนี้ • ตรวจแหล่งสำรอง");
      }
      this.audit("audio_error", {track: plain(t), ...detail});
      console.error(JSON.stringify({event: "audio_error", room: this.id, track: t.key, ...detail}));
    }, info => {
      const live = ["is_live", "is_upcoming"].includes(info.live_status);
      t.duration = live ? null : dur.clean(info.duration);
      dur.remember(t.url, t.duration);
      if (info.title) t.title = require("discord.js").escapeMarkdown(String(info.title).replace(/[\r\n]/g," ")).slice(0,180);
      sourceHealth.success();
      this.audit("source_metadata", {track: t.key, duration: t.duration, extractor: "playback"});
      this.save();
    },media));
    this.manual = false;
    t.r.volume.setVolume(this.s.volume / 100);
    this.p.play(t.r);
    this.armLoading();
    this.save((media ? "เล่นจากแหล่งสำรอง " : "เริ่มเล่น ") + t.title);
  }
  armLoading() {
    clearTimeout(this.loading);
    this.loading = setTimeout(() => {
      if (this.current) {
        this.current.failed = true;
        this.audit("startup_timeout", {track: plain(this.current), timeoutMs: 45000});
      }
      this.p.stop(true);
    }, 45000);
  }
  discord(member, cmd, arg, key) {
    if (cmd === "help")
      return Object.entries(descriptions)
        .map(([k, v]) => "/" + k + " — " + v)
        .join("\n");
    if (cmd === "queue") return list(this.s.queue, this.current, arg);
    if (cmd === "history")
      return list(
        this.s.history.filter((x) => x.url !== "!tone"),
        null,
        arg,
        true,
      );
    if (cmd === "now") return this.current?.title || "ไม่มีเพลงที่เล่น";
    const vc = member?.voice.channel;
    const err = checkControl(
      vc,
      this.conn?.joinConfig.channelId,
      key,
      this.current?.key,
    );
    if (err) return err;
    if (this.s.disabled) return "เซิร์ฟเวอร์ถูกระงับ";
    if (cmd === "playnow") {
      const n = Number(String(arg ?? "").trim());
      if (!Number.isInteger(n) || n < 1 || !this.s.queue[n - 1])
        return "ตรวจเลขลำดับจาก /queue";
      arg = this.s.queue[n - 1].key;
    }
    if (cmd === "move") {
      const [from, to] = String(arg).trim().split(/\s+/).map(Number);
      const q = this.s.queue;
      if (
        !Number.isInteger(from) ||
        !Number.isInteger(to) ||
        !q[from - 1] ||
        !q[to - 1]
      )
        return "ตรวจเลขลำดับจาก /queue";
      arg = { key: q[from - 1].key, target: q[to - 1].key };
    }
    if (cmd === "volume" && /^\d{1,3}$/.test(String(arg))) arg = Number(arg);
    if (cmd === "leave") {
      if (!this.conn) return "บอตไม่ได้อยู่ในห้องเสียง";
      this.leave(true, "ออกตามคำสั่ง /leave");
      return "ออกจากห้องแล้ว ใช้ /resume เพื่อเล่นคิวเดิม";
    }
    if (cmd === "join") {
      if (this.conn) return "บอตอยู่ในห้องนี้หรือกำลังเชื่อมต่อ";
      if (
        vc.type !== 2 ||
        !vc.joinable ||
        !vc.permissionsFor(vc.guild.members.me).has("Speak")
      )
        return "ตรวจสิทธิ์ดูช่อง เชื่อมต่อ และพูดในห้องเสียงปกติ";
      this.s.voice = vc.id;
      this.hold = true;
      this.save("เรียกเข้าห้องเสียง", member.displayName);
      this.next(true);
      return "กำลังเข้าห้อง <#" + vc.id + "> ใช้ /resume เพื่อเล่นคิวเดิม";
    }
    if (
      !this.conn &&
      ["play", "tone", "resume", "import", "loadplaylist"].includes(cmd)
    )
      this.s.voice = vc.id;
    return this.act(
      { id: member.id, by: member.displayName, discord: true },
      cmd,
      arg,
    );
  }
  act(user, cmd, arg) {
    const s = this.s,
      q = s.queue,
      t = this.current;
    const { by, id, admin, discord } = user;
    const guest = !admin && !discord;
    if (cmd === "disable" && admin) {
      s.disabled = !s.disabled;
      if (s.disabled) this.leave();
      this.save("สถานะระงับ " + s.disabled, by);
      return "บันทึกแล้ว";
    }
    if (s.disabled) return "เซิร์ฟเวอร์ถูกระงับ";
    if (
      guest &&
      (!s.guest ||
        ![
          "import",
          "loop",
          "shuffle",
          "saveplaylist",
          "loadplaylist",
          "play",
          "remove",
          "clear",
          "move",
          "mode",
          "pause",
          "resume",
          "skip",
          "playnow",
          "stop",
          "volume",
        ].includes(cmd))
    )
      return "ไม่มีสิทธิ์";
    let event;
    if (cmd === "import") return pl.commit(this, user, arg);
    if (["saveplaylist", "loadplaylist"].includes(cmd))
      return pl.library(this, user, cmd, arg);
    if (cmd === "shuffle") {
      s.mode = "manual";
      pl.shuffle(q);
      event = "สุ่มลำดับเพลงแล้ว";
    } else if (cmd === "loop" && ["off", "queue", "one"].includes(arg)) {
      s.loop = arg;
      event = "เล่นซ้ำ " + arg;
    } else if (cmd === "play" || cmd === "tone") {
      const url = cmd === "tone" ? "!tone" : parse(String(arg));
      if (!url || (cmd === "play" && url === "!tone"))
        return "ลิงก์ YouTube ไม่ถูกต้อง";
      const hasTitle = track => track?.url === url && track.title && track.title !== url.slice(-11);
      const known = hasTitle(t) ? t : q.find(hasTitle) || s.history.find(hasTitle);
      const item = {
        key: randomUUID(),
        url,
        title: url === "!tone" ? "เสียงทดสอบ" : known?.title || url.slice(-11),
        ...(sourceHealth.deferUntil(url) ? {notBefore: sourceHealth.deferUntil(url)} : {}),
        owner: id,
        by,
        seq: ++s.seq,
      };
      const seen = url === "!tone" ? 2 : dur.known(url);
      if (seen !== undefined) item.duration = seen;
      q.push(item);
      this.order();
      if (!known && !item.notBefore) item.metadata = title(item).then(() => this.save());
      event = "เพิ่มเพลง " + item.title;
    } else if (cmd === "remove") {
      const index = discord
        ? Number(arg) - 1
        : q.findIndex((x) => x.key === arg);
      if (!Number.isInteger(index) || !q[index]) return "ลบรายการนี้ไม่ได้";
      event = "ลบ " + q.splice(index, 1)[0].title;
      this.order();
    } else if (cmd === "clear") {
      s.loop = "off";
      q.length = 0;
      event = "ล้างคิว";
    } else if (cmd === "stop") {
      s.loop = "off";
      this.leave(false);
      event = "หยุดเล่น";
    } else if (cmd === "playnow") {
      const index = q.findIndex((x) => x.key === arg);
      if (index < 0) return "ไม่พบเพลงในคิว";
      const chosen = q.splice(index, 1)[0];
      q.unshift(chosen);
      event = "เล่นเลย " + chosen.title;
      if (t) {
        // same as skip: the interrupted song is not repeated by loop
        t.skipped = true;
        this.jump = chosen.key;
        this.p.stop(true);
      } else {
        this.hold = false;
        this.save(event, by);
        this.next();
        return event;
      }
    } else if (cmd === "skip" && t) {
      t.skipped = true;
      event = "ข้าม " + t.title;
      this.p.stop(true);
    } else if (cmd === "pause" && t) {
      this.manual = true;
      this.p.pause();
      event = "พักเพลง";
    } else if (cmd === "resume") {
      this.manual = false;
      if (this.count && !this.recovering) this.p.unpause();
      event = "เล่นต่อ";
    } else if (
      cmd === "voice" &&
      admin &&
      !this.conn &&
      this.channels.some((c) => c.id === arg)
    ) {
      s.voice = arg;
      event = "เลือก " + this.channel.name;
    } else if (cmd === "mode" && ["manual", "fair", "fifo"].includes(arg)) {
      s.mode = arg;
      if (arg === "fifo") q.sort((a, b) => a.seq - b.seq);
      this.order();
      event = "โหมด " + arg;
    } else if (cmd === "move") {
      const from = q.findIndex((x) => x.key === arg?.key),
        to = q.findIndex((x) => x.key === arg?.target);
      if (from < 0 || to < 0) return "ไม่พบรายการ";
      s.mode = "manual";
      q.splice(to, 0, q.splice(from, 1)[0]);
      event = "จัดลำดับคิวเอง";
    } else if (
      cmd === "volume" &&
      Number.isInteger(arg) &&
      arg >= 0 &&
      arg <= 100
    ) {
      s.volume = arg;
      t?.r.volume.setVolume(arg / 100);
      event = "เสียง " + arg + "%";
    } else if (cmd === "rotate" && admin) {
      s.code = randomUUID();
      event = "เปลี่ยนลิงก์";
    } else if (cmd === "guest" && admin) {
      s.guest = !s.guest;
      event = "สิทธิ์แขก " + s.guest;
    } else return "ยังใช้คำสั่งนี้ไม่ได้";
    if (t && ["pause", "resume"].includes(cmd))
      t.message?.edit(panel(t, this.manual)).catch(log);
    this.save(event, by);
    if (["play", "tone", "resume"].includes(cmd)) this.hold = false;
    if (["play", "tone", "resume", "voice"].includes(cmd)) this.next();
    return event;
  }
}
module.exports = { fair, Session, plain };
