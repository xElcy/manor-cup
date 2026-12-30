"use strict";
const Score = (() => {
  const points = [0, 1, 2, 3, 5];
  const emptySet = (map = "") => ({map, first: 0, halves: [-1, -1]});
  const manual = rules => ["chairs","direct"].includes(rules?.scoring);
  function label(rules) {
    if (rules?.scoring === "chairs") return "ハンターの吊り数のみ（1回"+rules.chairValue+"点）";
    if (rules?.scoring === "direct") return "得点を直接入力";
    if (rules?.hunterPoints) return rules.points.every(n=>n===0)?"脱落人数のみ（ハンターに加点）":"陣営別の配点";
    return (rules?.points||points).join("・")+" 点";
  }
  // halves stores the primary input for each half. -1 is always unplayed,
  // including when a hunter can finish with zero chairs or zero points.
  function half(set, i, rules) {
    const n = set.halves[i];
    if (n === -1) return null;
    const valid=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max;
    let scores;
    if (rules?.scoring === "chairs") {
      if (!valid(n,99)) throw Error("吊り数は0〜99回の整数で入力してください。");
      if (!valid(rules.chairValue,99)||!rules.chairValue) throw Error("吊り1回の配点は1〜99点です。");
      scores=[0,n*rules.chairValue];
    } else if (rules?.scoring === "direct") {
      const hunter=set.hunterScores?.[i];
      if (!valid(n,999)||!valid(hunter,999)) throw Error("両陣営の得点を0〜999の整数で入力してください。");
      scores=[n,hunter];
    } else {
      if (!valid(n,4)) throw Error("脱出人数は0〜4人です。");
      const scale=Array.isArray(rules)?rules:rules?.points||points;
      scores=[scale[n],(rules?.hunterPoints||scale)[4-n]];
    }
    return set.first === i ? scores : scores.reverse();
  }
  const cumulative=m=>!!(m?.fixed||m?.pointsOnly);
  function result(m) {
    const total = [0,0], wins = [0,0], rows = [];
    const limit = (m.bo + 1) / 2;
    let winner = -1, next = -1, extra = false, judge = false, started = false, reason = "";
    for (let i = 0; i < m.bo + Number(extra); i++) {
      const s = m.sets[i] || emptySet();
      if(m.fixed&&(s.first!==0||s.halves[1]!==-1))throw Error("固定戦は陣営交代なしで1試合ずつ記録します。");
      const halves = m.fixed?[half(s,0,m.rules)]:[half(s,0,m.rules),half(s,1,m.rules)], active = halves.some(Boolean), complete = halves.every(Boolean);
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
      if(cumulative(m)){
        rows[i].cumulative=total.slice();
        continue;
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
    if(cumulative(m)&&next<0){
      if(m.fixed&&m.goal){
        const hit=total[m.goalTeam]>=m.goal;
        winner=hit?m.goalTeam:1-m.goalTeam;
        reason=goalLabel(m)+(hit?" 達成":" 未達");
      }else{
        winner=total[0]===total[1]?-1:Number(total[1]>total[0]);
        reason="合計得点";
      }
    }
    const done = winner >= 0 || cumulative(m)&&next<0;
    return {rows, total, wins, done, winner, next, extra, judge, reason,
      status: done ? winner<0?"引き分け":"終了" : judge ? "判定待ち" : extra ? "延長戦" : started ? "進行中" : "開始前"};
  }
  const goalLabel=m=>m.goal?(m.goalTeam?"ハンター":"サバイバー")+"目標 "+Number(m.goal)+"点":"合計得点で勝負";
  const format=m=>m.fixed?"固定戦・全"+m.bo+"試合":m.pointsOnly?"合計点戦・全"+m.bo+"セット":"BO"+m.bo;
  return {points, cumulative, emptySet, half, result, manual, label, goalLabel, format};
})();
if (typeof module !== "undefined") module.exports = Score;
