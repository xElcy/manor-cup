"use strict";
const Score = (() => {
  const points = [0, 1, 2, 3, 5];
  const emptySet = (map = "") => ({map, first: 0, halves: [-1, -1]});
  function half(set, i, scale=points) {
    const n = set.halves[i];
    if (n === -1) return null;
    if (!Number.isInteger(n) || n < 0 || n > 4) throw Error("脱出人数は0〜4人です。");
    const scores = [scale[n], scale[4-n]];
    return set.first === i ? scores : scores.reverse();
  }
  function result(m) {
    const total = [0,0], wins = [0,0], rows = [];
    const limit = (m.bo + 1) / 2;
    let winner = -1, next = -1, extra = false, judge = false, started = false, reason = "";
    for (let i = 0; i < m.bo + Number(extra); i++) {
      const s = m.sets[i] || emptySet();
      const halves = [half(s,0,m.rules?.points),half(s,1,m.rules?.points)], active = halves.some(Boolean), complete = halves.every(Boolean);
      if (active && (winner !== -1 || next !== -1))
        throw Error("後のセットに結果があります。後のセットから順に記録を取り消してください。");
      if (halves[1] && !halves[0]) throw Error("先に前半の結果を入力してください。");
      if (winner < 0 && !complete && next < 0) next = i;
      const pts = [0,1].map(t => (halves[0]?.[t] ?? 0) + (halves[1]?.[t] ?? 0));
      started ||= active;
      rows.push({pts, halves, status: winner >= 0 ? "実施なし" : complete ? "終了" : active ? "進行中" : "未開始"});
      for (const t of [0,1]) {
        total[t] += pts[t];
        if (complete && pts[t] > pts[1-t]) wins[t]++;
      }
      if (!complete) continue;
      if (wins.includes(limit) || i >= m.bo-1) {
        const d = wins[0]-wins[1] || total[0]-total[1];
        if (d) {
          winner = d > 0 ? 0 : 1;
          reason = extra ? "延長戦" : wins[0] !== wins[1] ? "勝利セット数" : "合計得点";
        } else if (!extra) extra = true;
        else {
          judge = true;
          if ([0,1].includes(m.decision)) { winner = m.decision; reason = "運営判定"; }
        }
      }
    }
    if (!extra && m.sets[m.bo]?.halves.some(n => n >= 0)) throw Error("延長戦の結果を先に取り消してください。");
    const done = winner >= 0;
    return {rows, total, wins, done, winner, next, extra, judge, reason,
      status: done ? "終了" : judge ? "判定待ち" : extra ? "延長戦" : started ? "進行中" : "開始前"};
  }
  return {points, emptySet, half, result};
})();
if (typeof module !== "undefined") module.exports = Score;
