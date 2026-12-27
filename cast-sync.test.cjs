const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
global.Draft=require("./draft.js");
global.Score=require("./score.js");
global.Catalog=JSON.parse(fs.readFileSync(__dirname+"/catalog.js","utf8").split("const Catalog = ")[1].trim().slice(0,-1));
const {plan,count}=require("./cast-sync.js");
function match(){
 const rules=Draft.base();
 rules.mapBan=false;
 const m={teams:["A","B"],bo:3,rules,bp:true,sets:[Score.emptySet(),Score.emptySet(),Score.emptySet()]};
 Draft.configure(m,0,0,1);
 return m;
}
const input={map:"罪の森",picks:["気象学者","幸運児","一等航海士","呪術師","心の獣"],bans:[["野人","骨董商","弓使い","航空エンジニア"],[]]};
test("陣営固定の自動登録はマップの直後にキャラを選び、1回で次の試合に進む",()=>{
 const m=match();m.fixed=true;m.bo=2;
 m.rules.rounds[1].hunter=0;
 m.rules.maps=m.rules.global="off";
 for(const i of [0,1]){
  assert.equal(Draft.opening(m,i),i);
  assert(plan(m,i,0,input,3).scored);
  assert.equal(m.sets[i].first,0);
  assert(!Draft.read(m,i).entries.some(e=>e.role==="side"||e.k===1));
  assert.equal(Score.result(m).next,i===0?1:-1);
  assert.throws(()=>Draft.apply(m,i,null,true));
 }
 assert.deepEqual(Score.result(m).total,[6,2]);
});
test("吊り数・直接入力では脱出人数の登録を止めてPICKだけ同期する",()=>{
 for(const scoring of ["chairs","direct"]){
  const m=match();Object.assign(m.rules,{scoring,chairValue:1});
  const read=plan(m,0,0,input,4);
  assert(read.changed&&!read.scored);
  assert.equal(m.sets[0].draft.at(-1),"心の獣");
  assert.deepEqual(m.sets[0].halves,[-1,-1]);
  assert(!m.sets[0].readScore);
 }
});
test("自動登録したPICKだけを読み直す。禁止キャラと手動変更は保護する",()=>{
 for(const bp of [true,false]){
  const m=match();m.bp=bp;
  const first={...input,picks:["闘牛士",...input.picks.slice(1)]};
  plan(m,0,0,first);
  const s=m.sets[0],names=()=>s.details[0].players.map(p=>p.char);
  s.details[0].players[0].name="選手";
  const change=name=>({...first,picks:[name,...first.picks.slice(1)],named:[true]});
  assert(!plan(m,0,0,change("脱出マスター"),null,[]).changed);
  assert(!plan(m,0,0,change("野人"),null,["闘牛士"]).changed);
  assert(plan(m,0,0,change("脱出マスター"),null,["闘牛士"]).changed);
  assert.equal(names()[0],"脱出マスター");
  assert.equal(s.details[0].players[0].name,"選手");
  if(bp)assert.equal(s.draft[4],"脱出マスター");
  assert(!plan(m,0,0,change("医師"),null,["闘牛士"]).changed);
  assert.equal(names()[0],"脱出マスター");
 }
});
test("自動入力は設定順・陣営・配点を守り、同じ結果を次の半分に書き込まない",()=>{
 const m=match();
 m.rules.points=[0,1,2,3,4];
 assert(plan(m,0,0,input).changed);
 assert.deepEqual(m.sets[0].draft,["罪の森",1,"野人","骨董商","気象学者","幸運児","弓使い","一等航海士","航空エンジニア","呪術師","心の獣"]);
 assert(!plan(m,0,0,input).changed);
 assert(plan(m,0,0,input,4).scored);
 assert.deepEqual(Score.result(m).total,[0,4]);
 assert.throws(()=>plan(m,0,0,input,4));
 assert.deepEqual(m.sets[0].halves,[4,-1]);
 assert(plan(m,0,1,input,3).scored);
 assert.deepEqual(Score.result(m).total,[3,5]);
 assert.equal(Score.result(m).next,1);
});
test("未入力のマップBANと陣営は自動で飛ばさない。読めないスロットも残す",()=>{
 const m=match();
 m.rules.mapBan=true;
 Draft.configure(m,0,1,null);
 assert(!plan(m,0,0,input).changed);
 Draft.apply(m,0,"軍需工場");Draft.apply(m,0,"聖心病院");
 assert(plan(m,0,0,input).changed);
 assert.equal(Draft.read(m,0).next.role,"side");
 Draft.apply(m,0,0);
 const incomplete={...input,picks:["気象学者","","一等航海士","",""]};
 assert(plan(m,0,0,incomplete,2).changed);
 assert.equal(m.sets[0].halves[0],-1);
 assert.deepEqual(m.sets[0].readScore,{escapes:2,k:0});
 assert.equal(m.sets[0].draft.at(-1),"気象学者");
 assert(plan(m,0,0,input,2).scored);
 assert.equal(m.sets[0].readScore,undefined);
});
test("未検出は保留し、管理者が空白を確定した後はその次のBANから再開する",()=>{
 const m=match();
 const gap={...input,bans:[["野人","","弓使い","航空エンジニア"],[]]};
 plan(m,0,0,gap);
 assert.equal(Draft.read(m,0).next.action,"BAN");
 Draft.apply(m,0,Draft.blankBan);
 assert(plan(m,0,0,input,2).scored);
 assert.equal(m.sets[0].details[0].banS,"野人、空白、弓使い、航空エンジニア");
});
test("手入力や禁止キャラを優先し、重複を作らない",()=>{
 const m=match();
 m.rules.blocked.survivor.push("幸運児");
 assert.match(plan(m,0,0,input).reason,/選択不可/);
 Draft.apply(m,0,"医師");
 plan(m,0,0,input);
 assert.equal(m.sets[0].details[0].players[1].char,"医師");
 assert(!m.sets[0].draft.includes("幸運児"));
});
test("脱出4枠が揃うまで未確定。結果のみの対戦でも得点を記録",()=>{
 const m=match();m.bp=false;
 const rows=[["",""],["脱出"],["行方不明"],["行方不明"],[""]];
 assert.equal(count(rows),null);
 rows[4]=["行方不明"];
 assert.equal(count(rows),1);
 assert(plan(m,0,0,input,count(rows)).scored);
 assert.deepEqual(Score.result(m).total,[1,3]);
});
