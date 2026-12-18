const denied = new Map(), videoWait = new Map();
let until = 0, strikes = 0, lastBlock = 0, lastStart = -Infinity;
function block(now = Date.now()) {
  if (now - lastBlock > 3600000) strikes = 0;
  if (now < until) return until;
  strikes = Math.min(strikes + 1, 4);
  lastBlock = now;
  until = now + Math.min(1800000, 300000 * 2 ** (strikes - 1));
  return until;
}
function remaining(now = Date.now()) { return Math.max(0, until - now); }
function limited(text) { return /confirm.*not a bot|HTTP Error 429|Too Many Requests/i.test(text || ""); }
function reserve(now = Date.now()) {
  const wait = Math.max(0,lastStart + (denied.size ? 10000 : 5000) - now);
  if (!wait) lastStart = now;
  return wait;
}
function success(now = Date.now()) {
  if (now >= until) { strikes = 0; denied.clear(); }
}
function deferUntil(url, now = Date.now()) {
  const end = videoWait.get(url) || 0;
  if (end <= now) {videoWait.delete(url); return 0;}
  return end;
}
function note(text, url, now = Date.now()) {
  videoWait.set(url,now+300000);
  if(videoWait.size>2000) videoWait.delete(videoWait.keys().next().value);
  if (/HTTP Error 429|Too Many Requests/i.test(text)) return block(now);
  for (const [key,time] of denied) if(now-time>60000) denied.delete(key);
  denied.set(url,now);
  return denied.size >= 3 ? block(now) : 0;
}
module.exports = {block, remaining, limited, reserve, success, note, deferUntil};
