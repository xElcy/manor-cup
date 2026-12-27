// Local synthetic labels only. No portraits or player screenshots are needed.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",headless:true});
 try{
  const p=await browser.newPage();
  for(const file of ["catalog","vision-data","vision"])await p.addScriptTag({path:path.resolve(__dirname,"..",file+".js")});
  const rows=await p.evaluate(()=>{
   const scan=Vision.reader(Catalog);
   const c=document.createElement("canvas"),ctx=c.getContext("2d",{willReadFrequently:true});
   const names=["気象学者","幸運児","一等航海士","呪術師"];
   function read(width,hunter,borders=true,shift=0,timer,right=false,color){
    const scale=width/1918;c.width=width;c.height=Math.round(935*scale);
    ctx.scale(scale,scale);ctx.fillStyle="#162938";ctx.fillRect(0,0,1918,935);
    ctx.lineWidth=2;ctx.strokeStyle="#cde";ctx.fillStyle="white";ctx.textAlign="center";
    [294,477,656,839,1401].forEach((cx,i)=>{
     if(borders&&i!==4)ctx.strokeRect(cx-79,603,158,158);
     ctx.font='bold 24px Meiryo';
     ctx.fillText(i===4?hunter:names[i],cx+(i===4?shift:0),789);
     ctx.font='bold 22px Meiryo';
     ctx.fillText(i===4?"写真家":"User"+i,cx,823);
    });
    if(timer!=null){
     const x=right?1440:590;
     ctx.font="bold 26px Meiryo";
     ctx.fillText("残り：",x-63,274);ctx.fillText("秒",x+29,274);
     ctx.fillStyle=color||(timer<6?"#ef342c":"#66ffff");
     ctx.fillText(String(timer),x,274);
     // A stray coloured digit on the other side should not win.
     if(right)ctx.fillText("7",590,274);
     const clock=scan(ctx.getImageData(0,0,c.width,c.height))?.clock;
     return [clock?.side,clock?.seconds];
    }
    return scan(ctx.getImageData(0,0,c.width,c.height))?.picks;
   }
   const times=[read(1918,"未選択",true,0,56),read(1280,"書記官",true,0,5,true),
    read(1918,"書記官",true,0,17,true,"#c4e7eb"),read(1280,"未選択",true,0,28,false,"#72a4b1")];
   const drafts=[read(1918,"書記官"),read(1280,"「書記官」",true,30),read(1918,"キーガン"),read(1918,"書記官",false),read(1280,"未選択")];
   names.splice(0,4,"闘牛士","「脱出マスター」","ポストマン","脱出マスター");
   const changed=[1918,1280].map(w=>read(w,"書記官"));
   // Enlarged player cards in the cropped spectator view, before hunter selection.
   c.width=1880;c.height=929;
   ctx.fillStyle="#142937";ctx.fillRect(0,0,c.width,c.height);
   ctx.strokeStyle="#aabccc";ctx.lineWidth=3;ctx.textAlign="center";ctx.font="bold 30px Meiryo";
   ["オフェンス","幻灯師","人形師","占い師","未選択"].forEach((name,i)=>{
    const x=[25,245,460,680,1358][i];
    ctx.strokeRect(x,644,190,190);
    ctx.fillStyle="white";ctx.fillText(name,x+95,870);
    if(i<4){ctx.fillStyle="#55ffff";ctx.fillRect(x+145,810,35,8);}
   });
   const enlarged=scan(ctx.getImageData(0,0,c.width,c.height));
   const talent=[enlarged?.phase,enlarged?.empty[4],...enlarged?.picks||[]];
   ctx.fillStyle="#101720";ctx.fillRect(0,0,c.width,c.height);
   const cue=()=>Vision.scene(ctx.getImageData(0,0,c.width,c.height));
   const signals=[cue()];
   ctx.fillStyle="#475568";ctx.fillRect(730,80,430,130);
   ctx.fillStyle="#86919a";ctx.font="20px Meiryo";ctx.fillText("脱出口付近では特殊な風の音が聞こえる",940,840);
   signals.push(cue());
   // The first loading screen has a bright centre, no emblem yet,
   // and a dim hint very close to the bottom of a 16:9 capture.
   c.width=1280;c.height=720;
   const glow=ctx.createRadialGradient(640,195,0,640,195,480);
   glow.addColorStop(0,"#657997");glow.addColorStop(1,"#080f17");
   ctx.fillStyle=glow;ctx.fillRect(0,0,c.width,c.height);
   signals.push(cue());
   ctx.textAlign="center";ctx.fillStyle="#5d6874";ctx.font="17px Meiryo";
   ctx.fillText("毎日3回ランク戦を行うと、翌日にメールを通してランク秘宝ボーナスを受け取ることができる",640,675);
   signals.push(cue());
   c.width=1918;c.height=935;ctx.fillStyle="#152334";ctx.fillRect(0,0,c.width,c.height);
   ctx.lineWidth=3;ctx.strokeStyle="#dee";
   for(let j=0;j<4;j++){
    ctx.strokeRect(566+j*248,80,1,720);
    ctx.strokeRect(566,80+j*240,744,1);
   }
   ctx.strokeStyle="#ff5555";ctx.lineWidth=5;ctx.strokeRect(566,80,248,240);
   ctx.font="bold 24px Meiryo";ctx.fillStyle="white";ctx.fillText("Player",940,511);
   const parsed=scan(ctx.getImageData(0,0,c.width,c.height));
   const grid=[parsed?.kind,parsed?.grid?.cols,parsed?.grid?.rows,parsed?.grid?.cells[0],parsed?.grid?.cells[4]];
   ctx.fillStyle="#152334";ctx.fillRect(0,0,c.width,c.height);
   ctx.translate(-191.8,-93.5);ctx.scale(1.2,1.2);
   for(let j=0;j<4;j++){
    ctx.strokeRect(566+j*248,80,1,720);
    ctx.strokeRect(1595,156+j*145,94,108);
   }
   const area=scan(ctx.getImageData(0,0,c.width,c.height));
   // Four map columns, portraits at a different scale. Mock the small
   // brightness cells, including empty and centred single-icon rows.
   c.width=1913;c.height=970;
   ctx.fillStyle="#263448";ctx.fillRect(0,0,c.width,c.height);
   ctx.lineWidth=3;ctx.strokeStyle="#ddd";
   for(let j=0;j<5;j++)ctx.strokeRect(494+j*210,156,1,720);
   for(let j=0;j<4;j++)ctx.strokeRect(1579,140+j*174,114,134);
   const a=scan(ctx.getImageData(0,0,c.width,c.height));
   const marks=["0010100001446000045534100167420003584000001860000014251000000110",
    "0000011000033540006872100476860036599920010029810000074000000100"];
   function stamp(row,offset,id){
    const {x,y,w}=a.icons[row];
    [...marks[id]].forEach((v,k)=>{
     const gray=Math.round(75+v*10);
     ctx.fillStyle="rgb("+[gray,gray,gray]+")";
     ctx.fillRect(x+w*(k%8)/8,y+w*(offset+Math.floor(k/8)/8),w/8,w/8);
    });
   }
   stamp(1,.5,0);stamp(2,1,1);stamp(3,0,0);stamp(3,1,1);
   const counts=scan(ctx.getImageData(0,0,c.width,c.height)).icons.map(o=>o.talents.map(t=>t.key).join(""));
   return {times,drafts,changed,talent,signals,grid,cards:area?.icons?.length,iconWidth:area?.icons?.[0]?.w,counts};
  });
  console.log(rows);
  assert.deepEqual(rows.times,[["survivor",56],["hunter",5],["hunter",17],["survivor",28]]);
  rows.drafts.forEach((r,i)=>assert.deepEqual(r,["気象学者","幸運児","一等航海士","呪術師",i===4?"":"書記官"]));
  assert.deepEqual(rows.grid,["area",3,3,"hunter","locked"]);
  rows.changed.forEach(r=>assert.deepEqual(r,["闘牛士","脱出マスター","ポストマン","脱出マスター","書記官"]));
  assert.deepEqual(rows.counts,["","3","6","36"]);
  assert.equal(rows.cards,4);
  assert(Math.abs(rows.iconWidth-54*1.2)<1);
  assert.deepEqual(rows.talent,["サバイバー天賦",true,"オフェンス","幻灯師","人形師","占い師",""]);
  assert.deepEqual(rows.signals,["","loading","","loading"]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
