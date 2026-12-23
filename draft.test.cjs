const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const Draft=require("./draft.js");
const Score=require("./score.js");
global.Catalog=JSON.parse(fs.readFileSync(__dirname+"/catalog.js","utf8").split("const Catalog = ")[1].trim().slice(0,-1));
const create=bo=>({bo,sets:Array.from({length:bo},()=>Score.emptySet())});
function play(m,i,side,n){
 const {k}=Draft.read(m,i);
 for(let j=0;j<120;j++){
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
test("事前BANは全キャラに設定でき、グローバルBANとマップBANを切っても有効",()=>{
 for(const role of ["survivor","hunter","map"])for(const c of Catalog[role]){
  const m=create(1),r=m.rules=Draft.base();
  r.mapBan=false;r.global="off";
  r.blocked[role]=[c.name];
  r.rounds[0].survivor=0;
  if(role==="hunter")r.rounds[0].custom="HSSSS";
  Draft.validate(r,m.bo);
  assert.equal(Draft.read(m,0).next.action,"PICK");
  if(role!=="map"){Draft.apply(m,0,Catalog.map[0].name);Draft.apply(m,0,1);}
  assert.equal(Draft.read(m,0).blocked.get(c.name),"事前BAN");
  assert.throws(()=>Draft.apply(m,0,c.name));
  for(let i=0;i<=m.bo;i++){
   play(m,i,1,2);play(m,i,1,2);
   assert(!m.sets[i].draft.includes(c.name));
   for(const d of m.sets[i].details)assert(Catalog.hunter.some(c=>c.name===d.players[4].char));
  }
 }
});
test("再使用制限とチーム別のグローバルBAN",()=>{
 for(const mode of ["off","last","all","standard"]){
  const m=create(5),r=m.rules=Draft.base();
  r.mapBan=false;r.maps=mode==="standard"?"all":mode;r.global=mode;
  Draft.validate(r,m.bo);
  for(let i=0;i<=m.bo;i++){
   const n=mode==="off"?0:mode==="last"?Math.min(i,1):i;
   assert.equal(Draft.read(m,i).blocked.size,n);
   const map=Catalog.map.find(c=>!Draft.read(m,i).blocked.has(c.name));
   Draft.apply(m,i,map.name);Draft.apply(m,i,i%2);
   const a=Draft.read(m,i);
   assert.equal(a.blocked.size,4*(mode==="standard"?Math.min(n,4):n));
   for(const reason of a.blocked.values())assert.equal(reason,"グローバルBAN");
   play(m,i,i%2,2);play(m,i,i%2,2);
  }
 }
});
test("セット別の順番と延長戦、候補不足時の保存防止",()=>{
 const r=Draft.base();
 for(const bo of [1,3,5,7,9])Draft.validate(r,bo);
 Object.assign(r.rounds[0],{map:0,survivor:1,hunter:2,method:"hunter"});
 assert.equal(Draft.order(r.rounds[0]),"hhsSSSSH");
 assert.equal(Draft.round(r,3,3),r.rounds[9]);
 r.rounds[0].custom="hhsSSSSHH";assert.throws(()=>Draft.validate(r,3));
 r.rounds[0].custom="hhHsSSSS";Draft.validate(r,3);
 r.blocked.map=Catalog.map.slice(0,6).map(c=>c.name);
 assert.throws(()=>Draft.validate(r,3),/第3セット/);
 r.mapBan=false;assert.throws(()=>Draft.validate(r,3),/延長戦/);
 r.maps="last";Draft.validate(r,3);
 r.rounds[1].hunter=35;assert.throws(()=>Draft.validate(r,3),/ハンター/);
 r.rounds[1].hunter=0;r.rounds[1].survivor=50;assert.throws(()=>Draft.validate(r,3),/サバイバー/);
 Draft.validate(r,3,false);
 r.points[0]=NaN;assert.throws(()=>Draft.validate(r,3,false),/配点/);
});
test("対戦別の配点で勝敗・合計・延長を判定し、既存の対戦は変更しない",()=>{
 const m=create(3);
 m.sets[0].halves=[4,2];m.sets[1].halves=[1,3];m.sets[2].halves=[2,2];
 assert.equal(Score.result(m).winner,0);
 const other={...m,rules:Draft.base()};other.rules.points=[0,1,2,3,4];
 assert.deepEqual(Score.result(other).total,[12,12]);
 assert(Score.result(other).extra);
 other.rules.points=[0,1,2,4,5];
 assert.equal(Score.result(other).winner,1);
 assert.deepEqual(Score.result(m).total,[13,12]);
});
