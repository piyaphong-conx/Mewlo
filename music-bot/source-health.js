let until = 0, strikes = 0, lastBlock = 0;
function block(now = Date.now()) {
  if (now - lastBlock > 3600000) strikes = 0;
  strikes = Math.min(strikes + 1, 4);
  lastBlock = now;
  until = now + Math.min(1800000, 300000 * 2 ** (strikes - 1));
  return until;
}
function remaining(now = Date.now()) { return Math.max(0, until - now); }
function limited(text) { return /confirm.*not a bot|HTTP Error 429|Too Many Requests/i.test(text || ""); }
module.exports = {block, remaining, limited};
