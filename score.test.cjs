const {test} = require("node:test");
const assert = require("node:assert/strict");
const {result, emptySet, half} = require("./score.js");
const match = (bo,...pairs) => ({bo, sets:pairs.map(halves=>({...emptySet(),halves}))});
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
