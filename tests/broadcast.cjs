// In-memory matches only. Run with Playwright, Chrome and pngjs.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),{PNG}=require("pngjs");
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const Draft=require("../draft.js"),Score=require("../score.js");
global.Catalog=JSON.parse(fs.readFileSync(path.join(root,"catalog.js"),"utf8").split("const Catalog = ")[1].trim().slice(0,-1));
const key="W".repeat(22),edit="E".repeat(22);
const match={bo:3,bp:true,teams:["蒼月","紅蓮"],date:"2026-12-25",sets:[Score.emptySet(),Score.emptySet(),Score.emptySet()],rules:Draft.base()};
match.sets[0].halves=[3,1];match.sets[0].map="中華街";
match.sets[0].details=[["医師","騎士","骨董商","一等航海士","白黒無常"],["医師","騎士","骨董商","一等航海士","写真家"]].map(chars=>({players:chars.map(char=>({char}))}));
const values=["永眠町","赤の教会",0,"傭兵","祭司","芸者","占い師","機械技師","空軍","調香師","庭師","探鉱者","血の女王"];
const record={rev:1,art:7,title:"荘園カスタム杯",matches:[]};
const preview=process.env.MANOR_PREVIEW;
const origin="https://cup.test/";
(async()=>{
 const browser=await chromium.launch({channel:"chrome",headless:true});
 const errors=[];
 try{
  const ctx=await browser.newContext({viewport:{width:1280,height:720},permissions:["clipboard-read","clipboard-write"]});
  await ctx.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.pathname==="/rest/v1/rpc/manor_sync"){
    const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    const {access_key,seen,proposed}=req.postDataJSON();
    if(proposed||![key,edit].includes(access_key))errors.push("Unexpected write or token");
    return route.fulfill({headers,json:{status:"ok",editor:access_key===edit,links:access_key===edit?[edit,key]:null,rev:record.rev,data:seen===record.rev?null:record}});
   }
   if(preview&&u.host==="patchwiki.biligame.com")return route.continue();
   if(u.origin!==origin.slice(0,-1))return route.abort();
   const file=path.join(root,u.pathname==="/"?"/index.html":u.pathname);
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file});
  });
  const open=async url=>{
   const p=await ctx.newPage();p.setDefaultTimeout(8000);
   p.on("pageerror",e=>errors.push(e.message));
   await p.goto(url,{waitUntil:"domcontentloaded"});
   return p;
  };
  const admin=await open(origin+"#~"+edit);
  await admin.click("[data-act=share]");
  const address=await admin.inputValue("#url2");
  assert.equal(address,origin+"?view=cast#~"+key);
  assert.equal(await admin.getAttribute(".castLink","href"),origin+"?view=cast&sync=1#~"+edit);
  await admin.close();
  const p=await open(address);
  const wait=async()=>p.waitForFunction(rev=>state.rev===rev,record.rev);
  await wait();assert.match(await p.innerText(".onRound"),/対戦開始待ち/);
  assert.equal(await p.evaluate(()=>admin),false);
  // Synthetic frames only. No game screenshots, player names, or credentials are needed.
  const parsed=await p.evaluate(()=>{
   const c=document.createElement("canvas");c.width=1918;c.height=935;
   const ctx=c.getContext("2d",{willReadFrequently:true});
   const clear=()=>{ctx.fillStyle="#192d41";ctx.fillRect(0,0,c.width,c.height);};
   const pixels=()=>ctx.getImageData(0,0,c.width,c.height);
   const scan=Vision.reader(Catalog);
   // Bright snow obscures the map grid in a stretched 16:9 capture.
   // Neither two portraits nor bare terrain should switch the broadcast.
   c.width=1280;c.height=720;clear();
   ctx.fillStyle="#c4d2df";ctx.fillRect(300,65,665,576);
   for(let i=0;i<4;i++){
    const y=102+Math.round(145*i*.77);
    ctx.fillStyle="#e2dfcc";ctx.fillRect(1062,y,65,88);
    ctx.fillStyle="#233848";ctx.fillRect(1066,y+5,57,65);
    if(i===1&&scan(pixels(),[],false,true)?.kind==="area")throw Error("Incomplete area roster");
   }
   const snow=scan(pixels(),[],false,true);
   if(snow?.kind!=="area"||snow.icons.length!==4||!snow.viewport||snow.grid)throw Error("Missing ungridded spawn view");
   c.width=1918;c.height=935;
   clear();
   const empty=!scan(pixels())&&!Vision.result(pixels());
   ctx.lineWidth=2;ctx.strokeStyle="#ccdeff";ctx.fillStyle="white";ctx.textAlign="center";
   [215,398,577,760,1322].forEach((x,j)=>{
    ctx.strokeRect(x,603,157,157);
    ctx.font='bold 23px Meiryo';
    ctx.fillText(["医師","空軍","傭兵","祭司","写真家"][j],x+78,789);
   });
   const picks=scan(pixels())?.picks;
   c.width=1912;c.height=1016;clear();
   ctx.fillStyle="white";
   for(const y of [281,460,587,713,840]){
    ctx.fillRect(98,y,1720,2);
    for(const x of [687,917,1104,1334,1553])ctx.fillRect(x-6,y-23,12,4);
   }
   return {empty,picks,stats:Vision.result(pixels())};
  });
  const tracked=await p.evaluate(()=>{
   const accept=Vision.tracker();
   const next=(a,b,empty=false)=>accept({kind:"draft",picks:[a,b],empty:[empty,false],bans:[[],[]]});
   next("医師","空軍");
   const partial=next("医師","傭兵");
   const second=next("","傭兵");
   accept.pause();
   next("","傭兵",true);
   const clear=next("","傭兵",true);
   return [partial.picks,second.picks,clear.picks];
  });
  assert.deepEqual(tracked,[["医師",""],["医師","傭兵"],["","傭兵"]]);
  const conflict=await p.evaluate(()=>{
   const accept=Vision.tracker();
   const frame={kind:"draft",picks:[],empty:[],bans:[["脱出マスター"],[]]};
   accept(frame);accept(frame);
   const review=accept({...frame,bans:[[""],[]],conflicts:{"b0-0":{face:"脱出マスター",text:"作曲家"}}});
   const confirmed={...frame,bans:[["作曲家"],[]]};
   accept(confirmed);
   return [review.bans[0][0],accept(confirmed).bans[0][0]];
  });
  assert.deepEqual(conflict,["","作曲家"]);
  assert(parsed.empty);
  assert.deepEqual(parsed.picks,["医師","空軍","傭兵","祭司","写真家"]);
  assert.equal(parsed.stats.kind,"details");
  assert.deepEqual(parsed.stats.rows,Array.from({length:5},()=>Array(5).fill("-")));
  await p.click("#scanOpen");
  await p.selectOption('[data-field="p0"]',"医師");
  await p.fill('[data-field="a0"]',"36");
  await p.click("#analysisClose");await p.keyboard.press("3");
  assert.match(await p.innerText(".onStrip"),/医師/);
  assert.equal(await p.innerText(".talentText"),"36");
  await p.keyboard.press("4");
  assert.match(await p.innerText(".onFour .finalTalents"),/中治り[\s\S]+危機一髪/);
  await p.click("#scanOpen");
  assert.equal(await p.locator(".talentField").count(),4);
  const talents=p.locator(".talentField").first();
  for(const key of ["0","3","6"])await talents.locator('[data-talent="'+key+'"]').click();
  assert.equal(await talents.locator("input").inputValue(),"36");
  await p.click("#analysisClose");
  assert.equal(await p.locator(".onHunter .finalTalents").count(),0);
  assert.doesNotMatch(await p.innerText(".onLineup"),/[↑→↓←]/);
  await p.click("#scanOpen");
  await talents.locator('[data-talent=""]').click();
  await p.click("#analysisClose");await p.keyboard.press("3");
  await p.click("#scanOpen");await p.locator(".priorControls summary").click();
  await p.click("#copyPrior");
  for(let j=1;j<9;j++)await p.click("#addPrior");
  await p.click("#clearScan");
  assert.equal(await p.locator(".onPrior.survivor img").count(),1);
  assert.equal(await p.locator(".onPrior.hunter span").count(),9);
  await p.selectOption("#priorTeam","1");
  assert.equal(await p.locator(".onPrior").count(),0);
  await p.selectOption("#priorTeam","0");
  assert.equal(await p.locator(".onPrior.survivor span").count(),36);
  await p.click("#analysisClose");
  assert.equal(await p.locator(".talentText").count(),0);
  await p.click("#statsOpen");await p.click("#analysisClose");await p.keyboard.press("1");
  assert.deepEqual(await p.evaluate(()=>state.matches),[]);
  console.log("Local analysis, corrections and reset OK");
  await p.evaluate(()=>{
   const canvas=document.createElement("canvas");canvas.width=1280;canvas.height=720;
   const ctx=canvas.getContext("2d");
   const img=new Image();img.src="./art/4.jpg";
   navigator.mediaDevices.getDisplayMedia=async()=>{
    await img.decode();ctx.drawImage(img,0,340,img.width,img.width*9/16,0,0,1280,720);
    window.trackStream=canvas.captureStream(10);return trackStream;
   };
  });
  await p.click("#castCenter");await p.waitForSelector("#castStage.playing");
  await p.click("#castFull");
  await p.waitForFunction(()=>document.fullscreenElement);
  async function checkCapture(draft){
   await p.evaluate(async()=>{
    const capture=document.querySelector("#castScreen");
    capture.getBoundingClientRect();
    await Promise.all(capture.getAnimations().map(a=>a.finished));
   });
   const video=await p.locator("video").boundingBox(),stage=await p.locator("#castStage").boundingBox();
   assert(Math.abs(video.width-stage.width*(draft ? .8 : 1))<1);
   assert(Math.abs(video.width/video.height-16/9)<.001);
   if(!draft){assert(Math.abs(video.y-stage.y)<1);return;}
   const strip=await p.locator(".onStrip").boundingBox();
   assert(Math.abs(video.y+video.height-strip.y)<1,"game bottom must meet the pick strip");
   assert(stage.y-video.y<video.height*.05,"top crop below 5%");
   for(const rail of await p.locator(".draftRail").all()){
    const rect=await rail.boundingBox(),cards=await rail.locator(".cban").all();
    for(const card of cards){
     const b=await card.boundingBox();
     assert(b.y>=rect.y-1&&b.y+b.height<=rect.y+rect.height+1);
     if(cards.length<=5)assert(b.width>=rect.width*.8,"BAN card should fill the rail");
    }
   }
   for(const box of await p.locator(".cbans,.onPrior,.onMaps").all()){
    const b=await box.boundingBox();
    assert(b.x+b.width<=video.x+1||b.x>=video.x+video.width-1||b.y>=strip.y-1,"draft HUD obscures capture");
   }
  }
  const update=async()=>{record.rev++;await wait();};
  record.matches.push(match);
  Draft.apply(match,1,values.shift());await update();
  assert.equal(await p.innerText(".mapTurn strong"),"マップ PICK");
  assert.equal(await p.locator(".mapCard").count(),9);
  assert.match(await p.innerText(".mapHistory"),/永眠町/);
  await p.keyboard.press("9");
  await checkCapture(true);
  await p.keyboard.press("1");
  Draft.apply(match,1,values.shift());Draft.apply(match,1,values.shift());await update();
  await p.waitForTimeout(3900);
  assert.match(await p.innerText(".mapTurn strong"),/対戦待ち/);
  assert.equal(await p.innerText(".mapCard.chosen b"),"赤の教会");
  Draft.apply(match,1,values.shift());await update();
  await p.waitForSelector(".onStrip");
  for(const v of values.slice(0,-1))Draft.apply(match,1,v);
  await update();
  const snap=async n=>{if(preview){await p.waitForTimeout(1600);await p.screenshot({path:preview+"/"+n+".png"})}};
  assert.equal(await p.locator(".onPrior.survivor span").count(),4);
  assert.equal(await p.locator(".onPrior.hunter span").count(),1);
  assert.equal(await p.innerText(".onDesk strong"),"ハンター PICK");await snap("draft");
  Draft.apply(match,1,values.at(-1));await update();
  assert.equal(await p.locator(".onScore").count(),2);await snap("live");
  await checkCapture(false);
  await p.keyboard.press("3");await snap("bp-cast");
  assert.equal(await p.locator(".bpStage .onPlayer").count(),5);
  assert.equal(await p.locator(".draftRail").count(),0);
  const theater=await p.locator(".bpStage").boundingBox(),stageBox=await p.locator("#castStage").boundingBox();
  assert(Math.abs(theater.height-stageBox.height)<1);
  assert((await p.locator(".bpStage .onHunter").boundingBox()).height>stageBox.height*.55);
  await p.keyboard.press("9");
  await checkCapture(true);
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.keyboard.press("2");await checkCapture(false);
  await p.keyboard.press("9");await checkCapture(true);
  assert.equal(await p.locator("#castScreen").evaluate(el=>el.getAnimations().length),0);
  await p.emulateMedia({reducedMotion:"no-preference"});
  console.log("Automatic and manual game framing, return and reduced motion OK");
  await p.keyboard.press("4");await snap("lineup");
  await p.keyboard.press("6");
  assert.equal(await p.innerText(".cphase strong"),"試合中");
  assert.equal(await p.innerText(".cright .cpick b"),"血の女王");
  assert.equal(await p.innerText(".cleft .crole span"),"蒼月");
  assert.equal(await p.locator(".taken").count(),5);
  assert(await p.evaluate(()=>document.querySelector("video").srcObject===trackStream&&trackStream.active));
  if(preview){
   await p.waitForTimeout(2400);await p.screenshot({path:preview+"/cast.png"});
   console.log(await p.evaluate(()=>Array.from(document.images).map(i=>i.naturalWidth)));
  }
  await p.evaluate(()=>document.exitFullscreen());
  assert.equal(await p.innerText("#castAudio"),"音声を選ぶ");
  await p.evaluate(()=>{
   const Original=window.Audio;
   window.Audio=class extends Original{constructor(){super();window.testPlayer=this;}};
   const ctx=new AudioContext(),destination=ctx.createMediaStreamDestination();
   const osc=ctx.createOscillator(),gain=ctx.createGain();
   gain.gain.value=.01;osc.connect(gain).connect(destination);osc.start();
   navigator.mediaDevices.getDisplayMedia=async options=>{
    window.audioOptions=options;
    window.gameTrack=destination.stream.getAudioTracks()[0];
    return destination.stream;
   };
  });
  await p.click("#castAudio");
  await p.waitForFunction(()=>document.querySelector("#castLevel").value>0);
  assert.equal(await p.evaluate(()=>audioOptions.windowAudio),"window");
  assert.equal(await p.innerText("#castAudio"),"音声をオフ");
  await p.evaluate(()=>testPlayer.volume=.6);
  await p.click("#castPreview");
  await p.waitForFunction(()=>testPlayer.volume<.5);
  await p.click("#castPreview");
  await p.waitForFunction(()=>Math.abs(testPlayer.volume-.6)<.001);
  await p.click("#castPreview");
  await p.waitForFunction(()=>testPlayer.volume<.5);
  await p.click("#castMotion");
  await p.waitForFunction(()=>Math.abs(testPlayer.volume-.6)<.001);
  await p.click("#castMotion");
  console.log("Effects ducking, overlapping events and restore OK");
  for(const [key,name] of [["7","lobby"],["8","map"],["3","draft"],["4","team"]]){
   await p.keyboard.press(key);
   await p.waitForFunction(n=>document.querySelector("#fxMix").dataset.track===n,name);
   await p.waitForFunction(()=>testPlayer.volume===0);
  }
  await p.keyboard.press("6");
  await p.waitForFunction(()=>Math.abs(testPlayer.volume-.6)<.001);
  console.log("Scene music and game mix restored OK");
  await p.click("#castAudio");await p.waitForFunction(()=>document.querySelector("#castLevel").value===0);
  await p.click("#castAudio");await p.waitForFunction(()=>document.querySelector("#castLevel").value>0);
  assert(await p.evaluate(()=>document.querySelector("video").srcObject===trackStream));
  console.log("Independent audio track, meter, pause and resume OK");
  await p.click("#castOBS");
  const obsUrl=await p.evaluate(()=>navigator.clipboard.readText());
  assert.equal(obsUrl,origin+"?view=overlay#~"+key);
  const obs=await open(obsUrl);
  await obs.waitForSelector("#castBoard");assert.equal(await obs.locator("video").count(),0);
  for(const [width,height] of [[1280,720],[1920,1080]]){
   await obs.setViewportSize({width,height});
   await obs.waitForTimeout(320);
   const png=PNG.sync.read(await obs.screenshot({omitBackground:true}));
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const inside=x>=width*.075&&x<width*.925&&y>=height*.075&&y<height*.925;
    if(png.data[(y*width+x)*4+3]!==Number(!inside)*255)throw Error("alpha mismatch "+x+","+y);
   }
  }
  console.log("OBS alpha verified at both sizes");
  match.sets[1].halves[0]=2;
  await update();
  assert.equal(await p.innerText(".cleft .crole span"),"紅蓮");
  assert.equal(await p.locator(".taken").count(),0);
  assert.match(await p.innerText(".cset span"),/後半/);
  await p.keyboard.press("1");await p.click("#castStop");assert(await p.evaluate(()=>!trackStream.active));
  assert.equal(await p.evaluate(()=>gameTrack.readyState),"ended");
  record.upNext=["次戦A","次戦B"];
  match.sets[1].halves[1]=0;
  await update();assert.equal(await p.innerText(".onResultTeam.club0 strong:first-child"),"WIN");await p.bringToFront();await p.click("#castFull");await p.waitForFunction(()=>document.fullscreenElement);await snap("finish");
  await p.waitForSelector(".castWaiting",{timeout:11000});
  assert.match(await p.innerText(".castWaiting"),/次戦A/);
  const bad=await open(origin+"?view=cast#~"+edit);
  await bad.getByText("配信リンクが無効",{exact:false}).waitFor();
  assert.equal(await bad.locator("#production").count(),0);
  const unauthorized=await open(origin+"?view=cast&sync=1#~"+key);
  await unauthorized.getByText("配信リンクが無効",{exact:false}).waitFor();
  // Replay stable observations through the actual video timer without publishing game images.
  const studio=await open(origin+"?view=cast&sync=1#~"+edit);
  await studio.waitForSelector("#scanOpen");
  const testMatch=structuredClone(match);
  testMatch.sets=Array.from({length:3},()=>Score.emptySet());
  testMatch.rules.mapBan=false;
  Draft.configure(testMatch,0,0,1);
  record.matches.push(testMatch);record.rev++;
  await studio.waitForFunction(r=>state.rev===r,record.rev);
  let writes=0;
  await studio.route("**/rest/v1/rpc/manor_sync",async route=>{
   const req=route.request();
   if(req.method()!=="POST"||!req.postDataJSON().proposed)return route.fallback();
   const {access_key,seen,proposed}=req.postDataJSON();
   assert.equal(access_key,edit);assert.equal(seen,record.rev);
   assert(!JSON.stringify(proposed).includes("data:image"));
   writes++;Object.assign(record,proposed);
   return route.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{status:"ok",rev:record.rev}});
  });
  await studio.evaluate(()=>{
   const c=document.createElement("canvas");c.width=320;c.height=180;
   c.getContext("2d").fillRect(0,0,320,180);
   setInterval(()=>{
    const g=c.getContext("2d");
    g.fillStyle="black";g.fillRect(0,0,320,180);
    g.fillStyle="white";g.fillRect(15,20,15,15);g.fillRect(15,55,15,15);
   },140);
   navigator.mediaDevices.getDisplayMedia=async()=>c.captureStream(5);
   const picks=window.scanPicks=["気象学者","幸運児","一等航海士","呪術師","心の獣"];
   window.phase="lobby";
   Vision.reader=()=>()=>phase==="lobby"?{kind:"lobby"}:phase==="area"?{kind:"area",grid:window.testGrid,viewport:window.liveMap,icons:picks.slice(0,4).map((name,i)=>({name,x:5,y:5,w:40,h:80,
    talents:[...["36","0","","39"][i]].map((key,offset)=>({key,offset}))})).reverse(),hunter:window.noHunter?"":picks[4],ready:true}:
    ["pick","lock"].includes(phase)?{kind:"draft",map:"罪の森",picks:[...picks.slice(0,4),""],empty:[],locks:[true,true,true,true,false],named:[true,true,true,true,false],
     bans:[["野人","骨董商","弓使い","航空エンジニア"],[]],phase:phase==="pick"?"サバイバー天賦":"天賦確定"}:null;
   Vision.scene=()=>phase;
   Vision.summary=()=>phase==="result"?{kind:"summary",rows:[["",""],["脱出"],["行方不明"],["脱出"],["行方不明"]]}:null;
  });
  await studio.click("#castCenter");await studio.click("#scanOpen");await studio.check("#syncScan");await studio.click("#analysisClose");
  const advance=async (phase,selector)=>{
   await studio.evaluate(v=>window.phase=v,phase);
   await studio.waitForSelector(selector);
  };
  await studio.waitForTimeout(1600);
  assert.equal(await studio.locator(".mapShow").count(),1);
  assert.equal(writes,0);
  await advance("pick",'.onStrip .onFour .onLabel:has-text("気象学者")');
  // During survivor talents the hunter is still unselected. A long
  // recognition gap used to skip ahead after five failed scans.
  await studio.evaluate(()=>window.phase="unknown");
  await studio.waitForTimeout(3850);
  assert.equal(await studio.locator('#castStage[data-scene="2"] .onStrip').count(),1);
  await advance("pick",'.onDesk .castClock b:has-text("サバイバー天賦")');
  await advance("lock",'.onDesk .castClock b:has-text("次は サバイバー エリア選択")');
  await studio.waitForFunction(()=>state.matches.at(-1).sets[0].details?.[0]?.players[3].char==="呪術師");
  record.matches.at(-1).sets[0].details[0].players[4].name="海";
  record.rev++;
  await studio.waitForSelector('.onStrip .onHunter .onLabel:has-text("海")');
  await advance("area",'#castStage[data-scene="7"]');
  assert.equal(await studio.innerHTML("#castBoard"),"");
  await advance("loading",".onLineup .talentIcon");
  assert.deepEqual(await studio.locator(".onLineup .onPlayer").evaluateAll(cards=>cards.map(c=>c.querySelectorAll(".talentName").length)),[2,1,0,2,0]);
  assert.equal(await studio.locator(".onLineup .finalTalents").count(),3);
  assert.doesNotMatch(await studio.innerText(".onLineup"),/[↑→↓←]/);
  await studio.click("#scanOpen");
  await studio.locator(".talentField").first().locator('[data-talent="なし"]').click();
  assert.equal(await studio.locator(".onLineup .finalTalents").count(),2);
  await studio.locator(".talentField").first().locator('[data-talent=""]').click();
  assert.equal(await studio.locator(".onLineup .finalTalents").count(),3);
  await studio.click("#analysisClose");
  assert.equal(await studio.locator(".fxLate .fxHeart").count(),1);
  assert.match(await studio.innerText(".onHunter .onLabel"),/海\s*心の獣/);
  await advance("glass",".onScore");
  await studio.waitForSelector(".fxShatter");
  await studio.waitForSelector(".fxShatter",{state:"detached"});
  assert.equal(await studio.locator(".fxPane").count(),0);
  assert.match(await studio.innerText(".liveNames"),/海/);
  await advance("result",".onResults");
  await studio.waitForFunction(()=>state.matches.at(-1).sets[0].halves[0]===2);
  await studio.waitForTimeout(1900);
  assert.deepEqual(record.matches.at(-1).sets[0].halves,[2,-1]);
  assert.equal(record.matches.at(-1).sets[0].draft.at(-1),"心の獣");
  assert.equal(writes,3);
  await studio.waitForSelector(".castWaiting",{timeout:11000});
  assert.match(await studio.innerText(".castWaiting"),/後半/);
  await advance("lobby",".castWaiting");
  await studio.waitForTimeout(1600);
  assert.equal(await studio.locator(".castWaiting").count(),1);
  assert.equal(writes,3);
  await advance("pick",".onStrip");
  await studio.evaluate(()=>{window.noHunter=true});
  await advance("area",'#castStage[data-scene="7"]');
  await studio.waitForTimeout(1550);
  assert.equal(await studio.innerHTML("#castBoard"),"");
  await studio.evaluate(()=>window.liveMap={x:60,y:10,w:180,h:150,cols:0,rows:0,cells:[]});
  await studio.waitForSelector(".spLiveMap");
  assert.equal(await studio.locator(".spSeal").count(),0);
  assert.equal(await studio.locator(".spCard").count(),5);
  await studio.evaluate(()=>window.testGrid={x:60,y:10,w:180,h:150,cols:3,rows:3,cells:["locked","preview","","","","","","",""]});
  await studio.waitForSelector(".spMap:not(.spLiveMap)");
  await studio.waitForSelector('#fxMix[data-track="area"]',{state:"attached"});
  assert.equal(await studio.locator(".spSeal").count(),2);
  await studio.evaluate(()=>window.testGrid.cells[1]="locked");
  await studio.waitForSelector('.spTile:nth-child(2)[data-state="locked"]');
  await advance("loading",".onLineup .talentIcon");
  assert.match(await studio.innerText(".onHunter .onLabel"),/未判定/);
  assert.equal(await studio.locator(".fxLate").count(),0);
  await advance("glass",".onScore");
  // Losing the area frame entirely must not strand a partially read draft.
  await advance("pick",".onStrip");
  await advance("loading",".onLineup");
  // If the same five slots reappear, the cached draft must be restored.
  await advance("pick",".onStrip");
  await advance("loading",".onLineup");
  await advance("game",".onScore");
  await studio.waitForSelector(".fxShatter");
  const beforeReturn=writes;
  await advance("loading",".onResults");
  await studio.waitForTimeout(1000);
  assert.equal(await studio.locator(".onResults").count(),1);
  await studio.waitForSelector(".castWaiting",{timeout:11000});
  assert.equal(writes,beforeReturn);
  assert.equal(await studio.locator(".onLineup").count(),0);
  console.log("Post-game loading, ten-second results and waiting without scoring OK");
  await advance("pick",".onStrip");
  assert.equal(await studio.locator(".fxShatter,.fxPane").count(),0);
  const last=record.matches.at(-1);
  await studio.waitForFunction(()=>state.matches.at(-1).sets[0].details?.[1]?.players[3]?.char==="呪術師");
  const prevWrites=writes;
  Draft.apply(last,0,null,true);record.rev++;
  await studio.waitForFunction(r=>state.rev===r,record.rev);
  await studio.waitForTimeout(1600);
  assert.equal(writes,prevWrites);
  assert.doesNotMatch(await studio.innerText(".onStrip"),/呪術師/);
  await studio.evaluate(()=>window.scanPicks[3]="闘牛士");
  await studio.waitForFunction(()=>state.matches.at(-1).sets[0].details[1].players[3].char==="闘牛士");
  await studio.evaluate(()=>window.scanPicks[3]="脱出マスター");
  await studio.waitForFunction(()=>state.matches.at(-1).sets[0].details[1].players[3].char==="脱出マスター");
  assert.doesNotMatch(await studio.innerText(".onStrip"),/闘牛士/);
  assert.match(await studio.innerText(".onStrip"),/脱出マスター/);
  console.log("Live undo, stale capture, changed OCR and correction sync OK");
  console.log("Studio sync, lineup, area hunter, glass and single score OK");
  assert.deepEqual(errors,[]);console.log("viewer-only, capture, fullscreen, updates, swap, stop, victory OK");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
