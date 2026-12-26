const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"), fs=require("node:fs");
const src=fs.readFileSync(__dirname+"/app.js","utf8");
const merge=vm.runInNewContext(src.slice(src.indexOf("function mergeChanges"),src.indexOf("async function commit"))+"\nmergeChanges",{structuredClone,Score:require("./score.js")});
const board={rev:1,title:"荘園",art:9,matches:[{name:"A",pts:1},{name:"B",pts:2}]};
test("異なる対戦と大会情報への同時編集は両方を保持する",()=>{
 const a=structuredClone(board),b=structuredClone(board);
 a.title="春";a.matches[0].pts=4;
 b.art=3;b.rev++;b.matches[0]={pts:1,name:"A"};b.matches[1].pts=5;
 const result=merge(board,a,b);
 assert.equal(result.title,"春");assert.equal(result.art,3);
 assert.deepEqual(result.matches.map(x=>x.pts),[4,5]);
});
test("競合する更新・削除で新しい試合を上書きしない",()=>{
 const a=structuredClone(board),b=structuredClone(board);
 a.matches[0].pts=4;b.matches[0].pts=7;b.rev++;
 assert.throws(()=>merge(board,a,b),/他の管理者/);
 a.matches.shift();
 assert.throws(()=>merge(board,a,b),/他の管理者/);
 assert.equal(b.matches[0].pts,7);
});
test("同じ大会設定を同時に変えた場合は衝突を通知する",()=>{
 assert.throws(()=>merge(board,{...board,art:2},{...board,rev:2,art:4}),/他の管理者/);
});
function fresh(){
 return {rev:1,matches:[{bo:1,sets:[require("./score.js").emptySet()]}]};
}
function setPlayer(board,j,name){
 const s=board.matches[0].sets[0];
 s.details??=[{players:Array.from({length:5},()=>({name:"",char:"",out:""})),time:"",banS:"",banH:""},null];
 s.details[0].players[j].name=name;
 return s;
}
test("同時に入力された別選手・脱出人数を維持し、同一選手は競合を通知",()=>{
 const base=fresh(),a=fresh(),b=fresh();b.rev++;
 setPlayer(a,0,"花");setPlayer(b,1,"月").halves[0]=3;
 const s=merge(base,a,b).matches[0].sets[0];
 assert.equal(s.details[0].players[0].name,"花");
 assert.equal(s.details[0].players[1].name,"月");
 assert.equal(s.halves[0],3);
 setPlayer(b,0,"海");assert.throws(()=>merge(base,a,b),/他の管理者/);
});
test("同じ操作の二重送信は再保存せず、異なるPICKや得点は上書きしない",()=>{
 const base=fresh(),a=fresh(),b=fresh();b.rev++;
 a.matches[0].sets[0].draft=["医師"];b.matches[0].sets[0].draft=["医師"];
 assert.equal(merge(base,a,b),b);
 b.matches[0].sets[0].draft=["庭師"];
 assert.throws(()=>merge(base,a,b),/他の管理者/);
 a.matches[0].sets[0]={...require("./score.js").emptySet(),halves:[1,-1]};
 b.matches[0].sets[0]={...require("./score.js").emptySet(),halves:[3,-1]};
 assert.throws(()=>merge(base,a,b),/他の管理者/);
});
test("解析によるPICKと手動の担当選択を両方保存し、二重出場や巻き戻しを防ぐ",()=>{
 const base=fresh();
 const match=base.matches[0];
 match.bp=true;
 Object.assign(match.sets[0],{map:"軍需工場",draft:["軍需工場",0]});
 const a=structuredClone(base),b=structuredClone(base);b.rev++;
 setPlayer(a,0,"花");
 const next=setPlayer(b,0,"");
 next.draft.push("医師");next.details[0].players[0].char="医師";
 for(const [mine,theirs] of [[a,b],[b,{...a,rev:2}]]){
  const s=merge(base,mine,theirs).matches[0].sets[0];
  assert.equal(s.details[0].players[0].name,"花");
  assert.equal(s.details[0].players[0].char,"医師");
  assert.equal(s.draft.at(-1),"医師");
 }
 setPlayer(b,1,"花");assert.throws(()=>merge(base,a,b),/他の管理者/);
 setPlayer(b,1,"");next.draft.length=1;assert.throws(()=>merge(base,a,b),/他の管理者/);
});
test("陣営入れ替え中に他の管理者が記入した選手名を別チームに移さない",()=>{
 const base=fresh(),a=fresh(),b=fresh();b.rev++;
 a.matches[0].sets[0].first=1;
 setPlayer(b,0,"花");
 assert.throws(()=>merge(base,a,b),/他の管理者/);
});
