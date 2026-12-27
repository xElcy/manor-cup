const test=require("node:test"),assert=require("node:assert/strict");
const Clock=require("./cast-clock.js");
function draft(b,s,phase,clock,assigning=false){
 return {kind:"draft",bans:[Array(b).fill("B"),[]],picks:Array.from({length:5},(_,i)=>i<s?"P":""),phase,clock,assigning};
}
const area=(ready,hunter,seconds)=>({kind:"area",ready,grid:{cells:hunter?["hunter"]:[]},clock:{seconds}});
test("全13段階、早期確定、各5秒待機、エリア交代、開始待機",()=>{
 const clock=Clock.create();
 const moments=[
  [0,0,"サバイバー BAN","hunter",2,0],[2,0,"サバイバー PICK","survivor",2,2],
  [2,2,"サバイバー BAN","hunter",3,2],[3,2,"サバイバー PICK","survivor",3,3],
  [3,3,"サバイバー BAN","hunter",4,3],[4,3,"サバイバー PICK","survivor",4,4],
  [4,4,"サバイバー PICK","survivor",4,4],[4,4,"サバイバー天賦","survivor",4,4],
  [4,4,"サバイバー確定","hunter",4,5],[4,5,"ハンター天賦","hunter",4,5]
 ];
 assert.deepEqual(Clock.steps.map(s=>s[1]),[40,40,40,40,40,40,30,60,20,40,30,20,60]);
 let t=0;
 moments.forEach(([b,s,phase,side,afterB,afterS],i)=>{
  const seconds=Clock.steps[i][1]-2;
  clock.observe(draft(b,s,phase,{side,seconds},i>=6),t);
  assert.equal(clock.snapshot(t).index,i);
  assert.equal(clock.snapshot(t).seconds,seconds);
  t+=1300;
  const locked=i===9?"天賦確定":i===6||i===7?"サバイバー確定":i===8?"ハンター PICK":phase;
  clock.observe(draft(afterB,afterS,locked,{waiting:true},i>=6),t);
  assert.equal(clock.snapshot(t).index,i);
  assert.equal(clock.snapshot(t).seconds,5);
  assert.equal(clock.snapshot(t+2100).seconds,3);
  t+=4750;
 });
 for(const [frame,index,time] of [[area(false,false,21),10,21],[area(true,false,17),11,17],[area(true,true,51),12,51]]){
  clock.observe(frame,t);
  assert.equal(clock.snapshot(t).index,index);
  assert.equal(clock.snapshot(t).seconds,time);
  t+=2000;
 }
 clock.observe(area(true,true,0),t);
 clock.observe(area(true,true,0),t+450);
 assert.equal(clock.snapshot(t+500).seconds,0);
 clock.reset();assert.equal(clock.snapshot(t),null);
});
test("同じ映像・一度だけの誤読で延長しない。連続した秒数で再同期する",()=>{
 const c=Clock.create(),read=(seconds,t)=>c.observe(draft(4,4,"サバイバー天賦",{side:"survivor",seconds}),t);
 read(56,0);read(56,700);read(56,1900);read(56,2100);
 assert.equal(c.snapshot(2100).seconds,54);
 assert.equal(c.snapshot(2100).source,"推定");
 read(4,2200);assert.equal(c.snapshot(2200).seconds,54);
 read(53,2700);assert.equal(c.snapshot(2700).seconds,53);
 read(39,2850);read(38,3100);assert.equal(c.snapshot(3100).seconds,38);
 assert.equal(c.snapshot(3100).source,"映像");
 assert.equal(c.snapshot(91000).index,7);assert.equal(c.snapshot(91000).seconds,0);
 c.set(8,false,12,99000);assert.equal(c.snapshot(101000).seconds,10);
 assert.equal(c.snapshot(101000).source,"手動");
});
test("待機後の推定は次の1段階に限る。未確定の0秒では進まない",()=>{
 const c=Clock.create();
 c.observe(draft(2,0,"サバイバー BAN",{waiting:true}),0);
 assert.equal(c.snapshot(6500).seconds,39);
 assert.equal(c.snapshot(80000).index,1);
 c.observe(draft(2,0,"サバイバー PICK",{side:"survivor",seconds:0}),81000);
 assert.equal(c.snapshot(87000).seconds,0);
 assert.equal(c.snapshot(87000).index,1);
});
test("待機や開始前の秒数の誤読は、同じ段階の連続した読み取りで戻す",()=>{
 const c=Clock.create();
 c.observe(draft(4,4,"サバイバー天賦",{waiting:true}),0);
 const active=draft(4,4,"サバイバー天賦",{side:"survivor",seconds:48});
 c.observe(active,280);
 assert.equal(c.snapshot(280).waiting,true);
 c.observe(active,560);
 assert.equal(c.snapshot(560).seconds,48);
 c.observe(area(false,false,51),1000);
 c.observe(area(false,false,21),1420);
 assert.equal(c.snapshot(1420).index,12);
 c.observe(area(false,false,20),1840);
 assert.equal(c.snapshot(1840).index,10);
 assert.equal(c.snapshot(1840).seconds,20);
});
test("誤って先の段階を表示しても左右のカウントが続けばやり直さずに復帰",()=>{
 const c=Clock.create();
 c.observe(draft(4,5,"ハンター天賦",{side:"hunter",seconds:34}),0);
 const active=seconds=>draft(4,4,"サバイバー天賦",{side:"survivor",seconds});
 c.observe(active(52),180);
 assert.equal(c.snapshot(180).index,9);
 c.observe(active(51),460);
 assert.equal(c.snapshot(460).index,7);
 assert.equal(c.snapshot(460).seconds,51);
 c.observe(draft(4,4,"サバイバー確定",{waiting:true}),900);
 c.observe(draft(4,3,"サバイバー天賦",{side:"hunter",seconds:17}),6040);
 assert.equal(c.snapshot(6040).index,8);
 assert.equal(c.snapshot(6040).seconds,17);
});
test("読み取りの抜けを挟んでも秒数を補正し、同じ数字では延長しない",()=>{
 const c=Clock.create(),r=n=>draft(2,2,"サバイバー BAN",{side:"hunter",seconds:n});
 c.observe(r(38),0);c.observe(r(13),240);c.observe(r(),490);
 c.observe(r(12),770);c.observe(r(12),1340);
 assert.equal(c.snapshot(1800).seconds,11);
});
test("4人目の仮選択が早くても40秒枠を天賦に飛ばさない",()=>{
 const c=Clock.create();
 c.observe(draft(4,4,"サバイバー PICK",{side:"survivor",seconds:37}),100);
 assert.equal(c.snapshot(100).index,5);
 c.observe(draft(4,4,"サバイバー PICK",{waiting:true}),700);
 assert.equal(c.snapshot(700).label,"次は 担当キャラ決定");
});
