const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"), fs=require("node:fs");
const src=fs.readFileSync(__dirname+"/app.js","utf8");
const merge=vm.runInNewContext(src.slice(src.indexOf("function mergeChanges"),src.indexOf("async function commit"))+"\nmergeChanges",{structuredClone});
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
