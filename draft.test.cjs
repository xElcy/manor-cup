const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const Draft=require("./draft.js");
const Score=require("./score.js");
global.Catalog=JSON.parse(fs.readFileSync(__dirname+"/catalog.js","utf8").split("const Catalog = ")[1].trim().slice(0,-1));
const create=bo=>({bo,sets:Array.from({length:bo},()=>Score.emptySet())});
function play(m,i,side,n){
 const {k}=Draft.read(m,i);
 for(let j=0;j<18;j++){
  const {next,blocked}=Draft.read(m,i);
  if(!next)break;
  const value=next.role==="side"?side:Catalog[next.role].find(c=>!blocked.has(c.name)).name;
  Draft.apply(m,i,value);
 }
 assert.equal(Draft.read(m,i).next,null);
 m.sets[i].halves[k]=n;
}
test("マップBANと陣営選択を一手ずつ取り消せる",()=>{
 const m=create(3);
 assert.equal(Draft.read(m,0).next.actor,1);
 Draft.apply(m,0,"赤の教会");
 assert.throws(()=>Draft.apply(m,0,"赤の教会"));
 Draft.apply(m,0,"聖心病院");
 assert.equal(Draft.read(m,0).next.actor,0);
 Draft.apply(m,0,"軍需工場");
 Draft.apply(m,0,1);
 assert.equal(Draft.read(m,0).next.actor,0);
 Draft.apply(m,0,null,true);
 assert.equal(Draft.read(m,0).next.role,"side");
 Draft.apply(m,0,null,true);
 assert.equal(m.sets[0].map,"");
});
test("同一ハーフは重複不可、交代後は別のチームが同じキャラを使用可能",()=>{
 const m=create(3);
 play(m,0,0,2);
 assert.equal(Draft.read(m,0).k,1);
 assert.throws(()=>Draft.apply(m,0,null,true));
 Draft.apply(m,0,"医師");
 assert.throws(()=>Draft.apply(m,0,"医師"));
 play(m,0,0,2);
 const r=Draft.read(m,1);
 assert.equal(r.blocked.get(m.sets[0].map),"使用済み");
 assert.equal(r.blocked.size,1);
 assert.equal(r.next.actor,0);
 Draft.apply(m,1,"軍需工場");
 Draft.apply(m,1,"赤の教会");
 Draft.apply(m,1,1);
 const sv=Draft.read(m,1);
 assert.equal(sv.blocked.size,4);
 const old=m.sets[0].details[1].players[0].char;
 assert.throws(()=>Draft.apply(m,1,old));
});
test("BO3・BO5と延長のマップ枚数、各陣営のBAN数とPICK数",()=>{
 for(const bo of [1,3,5,7,9]){
  const m=create(bo);
  for(let i=0;i<=bo;i++){
   const r=Draft.read(m,i);
   assert.equal(r.steps.filter(x=>x.role==="map"&&x.action==="BAN").length,i===bo?0:[2,1,1][i]||0);
   for(const k of [0,1]){
    const seq=r.steps.filter(x=>x.k===k).map(x=>x.role[0]+x.action[0]);
    const h=i===bo?2:Math.min(i,2);
    assert.deepEqual(seq,["sB","sB",...Array(h).fill("hB"),"sP","sP","sB","sP","sB","sP","hP"]);
    play(m,i,i%2,2);
    assert.equal(m.sets[i].details[k].players.filter(p=>p.char).length,5);
   }
  }
  assert.equal(Score.result(m).judge,true);
 }
});
