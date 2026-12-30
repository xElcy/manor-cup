const {test} = require("node:test");
const assert = require("node:assert/strict");
const {result, emptySet, half} = require("./score.js");
const match = (bo,...pairs) => ({bo, sets:pairs.map(halves=>({...emptySet(),halves}))});
test("固定戦は偶数試合でも全試合を行い、勝利数より累計を優先する",()=>{
 const m={...match(4,[3,-1],[3,-1],[3,-1]),fixed:true};
 assert.equal(result(m).next,3);
 assert.deepEqual(result(m).rows[1].cumulative,[6,2]);
 m.sets.push({...emptySet(),halves:[0,-1]});
 m.rules={points:[0,1,2,3,10]};
 const r=result(m);
 assert.deepEqual(r.wins,[3,1]);assert.deepEqual(r.total,[9,13]);
 assert.equal(r.winner,1);assert.equal(r.next,-1);
 assert(r.rows.every(row=>row.halves.length===1));
});
test("固定戦は同点で引き分け、目標値ちょうどで達成、不達なら相手の勝ち",()=>{
 const m={...match(2,[0,-1],[4,-1]),fixed:true};
 const r=result(m);
 assert(r.done&&!r.extra&&!r.judge&&r.winner===-1);
 for(const t of [0,1]){
  m.goalTeam=t;m.goal=5;
  assert.equal(result(m).winner,t);
  m.goal=6;assert.equal(result(m).winner,1-t);
 }
 m.sets[1].halves[1]=1;
 assert.throws(()=>result(m),/固定戦/);
});
test("吊り数は脱落人数を超えてもよい。空欄と0回を区別し陣営交代と延長を反映",()=>{
 const m=match(1,[6,-1]);
 m.rules={scoring:"chairs",chairValue:2};
 assert.deepEqual(result(m).total,[0,12]);
 m.sets[0].halves[1]=0;
 assert.equal(result(m).winner,1);
 m.sets[0].first=1;
 assert.equal(result(m).winner,0);
 m.sets[0].halves[1]=6;
 assert(result(m).extra);
 m.sets.push({...emptySet(),halves:[0,1]});
 assert.deepEqual(result(m).total,[14,12]);
 m.sets[1].halves[0]=1.5;
 assert.throws(()=>result(m),/吊り数/);
});
test("陣営別とハンターの脱落人数のみ",()=>{
 const m=match(1,[4,1]);
 m.rules={points:[0,0,0,0,0],hunterPoints:[0,1,2,3,4]};
 assert.deepEqual(result(m).total,[3,0]);
 m.rules.points=[0,2,4,6,8];
 assert.deepEqual(result(m).total,[11,2]);
});
test("直接入力は両陣営の数値を要求しチーム順で合算",()=>{
 const m=match(1,[13,0]);m.rules={scoring:"direct"};
 assert.throws(()=>result(m),/両陣営/);
 m.sets[0].hunterScores=[2,9];
 assert.deepEqual(result(m).total,[22,2]);
});
test("全脱出人数と陣営交代",()=>{
 const points=[[0,5],[1,3],[2,2],[3,1],[5,0]];
 points.forEach((p,n)=>{
  for (const first of [0,1]){
   const set={first,halves:[n,n]};
   assert.deepEqual(half(set,first),p);
   assert.deepEqual(half(set,1-first),p.slice().reverse());
  }
 });
});
test("BO3の早期決着と未実施セット",()=>{
 const m=match(3,[4,0],[3,2]);
 const r=result(m);
 assert.deepEqual(r.total,[15,3]);
 assert.equal(r.winner,0);
 assert.equal(r.rows[2].status,"実施なし");
 assert.throws(()=>result(match(3,[4,0],[3,2],[0,1])));
});
test("BO5の過半数",()=>{
 assert.equal(result(match(5,[0,3],[0,1])).done,false);
 assert.equal(result(match(5,[0,3],[0,1],[0,4])).winner,1);
});
test("合計点方式は全前後半を行い、先取も延長もせず累計で決定",()=>{
 const m={...match(3,[3,2],[3,2],[-1,-1]),pointsOnly:true};
 assert.equal(result(m).next,2);
 m.sets[2].halves=[0,4];
 const r=result(m);
 assert.deepEqual(r.wins,[2,1]);assert.equal(r.winner,1);
 const tie=result({...match(2,[2,2],[3,3]),pointsOnly:true});
 assert.equal(tie.done,true);assert.equal(tie.extra,false);assert.equal(tie.winner,-1);
});
test("同勝利数なら合計点",()=>{
 const r=result(match(3,[4,0],[1,2],[2,2]));
 assert.deepEqual(r.wins,[1,1]);
 assert.equal(r.winner,0);
 assert.equal(r.reason,"合計得点");
});
test("得点差があってもセット勝利数を優先",()=>{
 const r=result(match(3,[0,4],[2,1],[2,1]));
 assert.ok(r.total[0]<r.total[1]);
 assert.equal(r.winner,0);
});
test("延長戦の前半、後半、手動判定",()=>{
 const m=match(3,[1,1],[4,0],[0,4]);
 assert.equal(result(m).next,3);
 m.sets.push({...emptySet(),halves:[3,-1]});
 assert.equal(result(m).done,false);
 m.sets[3].halves[1]=4;
 assert.equal(result(m).winner,1);
 m.sets[3].halves[1]=3;
 assert.equal(result(m).judge,true);
 assert.equal(result(m).done,false);
 m.decision=0;
 assert.equal(result(m).winner,0);
});
test("入力順と範囲の確認",()=>{
 for(const m of [match(3,[-1,2]),match(1,[5,0]),match(3,[2,-1],[1,0])])assert.throws(()=>result(m));
});
