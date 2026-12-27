// Synthetic decisions only. Optional MANOR_PREVIEW loads the site's usual images.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const path=require("node:path"),fs=require("node:fs");
const root=path.resolve(__dirname,".."),preview=process.env.MANOR_PREVIEW;
(async()=>{
 const browser=await chromium.launch({channel:"chrome",headless:true});
 try{
  const p=await browser.newPage({viewport:{width:1280,height:820}});
  const errors=[];
  p.setDefaultTimeout(6000);
  p.on("pageerror",e=>errors.push(e.message));
  await p.route("**/*",route=>{
   const u=new URL(route.request().url());
   if(u.pathname==="/rest/v1/rpc/manor_sync"){
    const req=route.request();
    if(req.method()==="POST"&&req.postDataJSON().proposed)errors.push("Unexpected write");
    return route.fulfill({headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*"},json:{editor:false,status:"ok",rev:0}});
   }
   if(preview&&u.hostname==="patchwiki.biligame.com")return route.continue();
   if(u.origin!=="https://cup.test")return route.abort();
   const file=path.join(root,u.pathname==="/"?"/index.html":u.pathname);
   return file.startsWith(root+path.sep)&&fs.existsSync(file)?route.fulfill({path:file}):route.abort();
  });
  await p.goto("https://cup.test/?view=cast#~"+"W".repeat(22),{waitUntil:"domcontentloaded"});
  await p.waitForSelector("#castMotion");
  const peaks=await p.evaluate(async()=>{
   const levels=[];
   for(const kind of ["ban","pick","hunter","glass"]){
    const ctx=new OfflineAudioContext(1,96000,48000);
    CastAudio.render(ctx,ctx.destination,kind,0);
    const audio=(await ctx.startRendering()).getChannelData(0);
    levels.push(audio.reduce((a,v)=>Math.max(a,Math.abs(v)),0));
   }
   return levels;
  });
  console.log("Effect peaks before volume control",peaks);
  assert(peaks.every(v=>v>.05&&v*.5<1));
  const cards=p.locator(".fxCard");
  const snap=async (name,time=850)=>{
   if(!preview)return;
   await p.evaluate(async time=>{
    for(const a of document.querySelector("#castEffects").getAnimations({subtree:true})){
     a.pause();a.currentTime=time;
    }
    await Promise.all([...document.querySelectorAll(".fxPortrait img")].map(i=>i.decode().catch(()=>{})));
   },time);
   await p.locator("#castStage").screenshot({path:path.join(preview,name+".png")});
  };
  await p.evaluate(()=>{
   const m={bp:true,bo:1,sets:[Score.emptySet()],rules:Draft.base(),teams:["白夜","紅蓮"],date:"2026-12-25"};
   m.rules.mapBan=false;
   Draft.configure(m,0,0,0);Draft.apply(m,0,"軍需工場");
   window.updateCast=(...names)=>{
    for(const name of names)Draft.apply(m,0,name,name===null);
    Broadcast.render({title:"荘園カスタム杯",matches:[m],art:7});
   };
   updateCast();
  });
  await p.keyboard.press("3");
  await p.waitForFunction(()=>document.querySelector("#fxMix").dataset.track==="draft");
  const bar=await p.evaluate(async()=>{
   CastClock.observe({kind:"draft",picks:[],bans:[[]],phase:"サバイバー BAN",clock:{side:"hunter",seconds:9}});
   CastClock.paint();
   const fill=document.querySelector(".clockFill"),run=fill.run.motion;
   const size=()=>new DOMMatrixReadOnly(getComputedStyle(fill).transform).a;
   await run.ready;
   const start=size();
   await new Promise(resolve=>setTimeout(resolve,380));
   CastClock.paint();
   const end=size(),same=fill.run.motion===run;
   CastClock.reset();CastClock.paint();
   return {same,start,end};
  });
  assert(bar.same&&bar.end<bar.start&&bar.end>0);
  console.log("Continuous countdown",bar);
  assert.equal(await cards.count(),0);
  await p.evaluate(()=>updateCast("祭司"));
  assert.equal(await p.innerText(".fxAction"),"BAN");
  assert.equal(await p.innerText(".fxTeam"),"紅蓮");
  assert.equal(await p.locator(".fxChain").count(),2);
  await snap("ban");
  await p.evaluate(()=>{window.lastCard=document.querySelector(".fxCard");updateCast();});
  assert(await p.evaluate(()=>lastCard===document.querySelector(".fxCard")));
  await p.evaluate(()=>updateCast(null));
  assert.equal(await cards.count(),0);
  await p.evaluate(()=>updateCast("空白","空白"));
  assert.equal(await cards.count(),0);
  await p.evaluate(()=>updateCast("気象学者"));
  assert.equal(await p.innerText(".fxAction"),"PICK");
  assert.equal(await p.innerText(".fxTeam"),"白夜");
  await snap("pick");
  await p.evaluate(()=>{
   for(const a of document.querySelector(".fxShow").getAnimations())a.finish();
  });
  await p.waitForSelector(".fxCard",{state:"detached"});
  await p.evaluate(()=>updateCast("幸運児","医師","一等航海士"));
  assert.equal(await cards.count(),2);
  assert.deepEqual(await p.locator(".fxName").allTextContents(),["幸運児","一等航海士"]);
  await snap("pair");
  await p.evaluate(()=>{for(const a of document.querySelector(".fxShow").getAnimations())a.finish();});
  await p.waitForSelector(".fxBan");
  assert.equal(await p.innerText(".fxName"),"医師");
  await p.keyboard.press("4");assert.equal(await cards.count(),0);
  await p.keyboard.press("3");assert.equal(await cards.count(),0);
  await p.keyboard.press("e");await p.evaluate(()=>updateCast("傭兵","庭師"));
  assert.equal(await cards.count(),0);
  await p.keyboard.press("e");
  await p.click("#castPreview");assert.equal(await cards.count(),1);
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.click("#castMotion");
  assert.equal(await cards.count(),0);
  assert.equal(await p.innerText("#castMotion"),"演出 OFF");
  assert(await p.isDisabled("#castPreview"));
  await p.keyboard.press("e");
  assert.equal(await p.innerText("#castMotion"),"演出 ON");
  await p.emulateMedia({reducedMotion:"no-preference"});
  await p.click("#castPreview");await p.waitForSelector(".fxCard",{state:"detached"});
  // A provisional OCR pick is visible on the strip but must not trigger the reveal.
  await p.evaluate(()=>{
   const decorate=Analysis.decorate;
   Analysis.decorate=(...args)=>{
    const f=decorate(...args),players=structuredClone(f.players);
    players[4].char="書記官";
    return {...f,players,scene:2,confirmed:[null,null,null,null,window.locked?"書記官":null]};
   };
   updateCast();
  });
  assert.equal(await cards.count(),0);
  await p.evaluate(()=>{window.locked=true;updateCast();});
  assert.equal(await p.innerText(".fxHunter .fxName"),"書記官");
  assert.match(await p.innerText(".onHunter .onLabel"),/書記官/);
  assert.equal(await p.locator(".fxHeart").count(),1);
  assert.equal(await p.locator(".fxSplinters polygon").count(),51);
  assert.equal(await p.locator(".fxHalo").count(),0);
  await snap("hunter-pulse",800);
  await snap("hunter-break",1270);
  await snap("hunter",2290);
  assert.equal(await p.innerText(".fxTeam"),"紅蓮");
  assert(await p.evaluate(()=>{
   const el=document.querySelector(".fxCard");window.locked=false;updateCast();window.locked=true;updateCast();
   return el===document.querySelector(".fxCard");
  }));
  // The fourth preview breaks the lineup without changing layout or state.
  const layout=await p.inputValue("#castScene");
  await p.click("#castPreview");await p.click("#castPreview");
  await p.waitForSelector(".fxShatter");
  await p.waitForFunction(()=>document.querySelector(".fxPane")?.style.clipPath.startsWith("path("));
  await p.click("#castMotion");
  assert.equal(await p.locator(".fxPane,.fxShatter").count(),0);
  assert.equal(await p.inputValue("#castScene"),layout);
  await p.click("#castMotion");
  // Reproduce a first visit on a PC with motion reduction already enabled.
  await p.evaluate(()=>localStorage.removeItem("manorCast.motion"));
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.reload();
  await p.waitForSelector("#castMotion:enabled");
  assert.equal(await p.innerText("#castMotion"),"演出 OFF");
  await p.click("#castMotion");
  assert.equal(await p.innerText("#castMotion"),"演出 ON");
  await p.click("#fxMix summary");
  await p.locator("#fxMix input[type=range]").first().fill("23");
  assert.equal(await p.innerText("#fxMix output"),"23%");
  await p.locator("#fxMix input").first().uncheck();
  assert.equal(await p.innerText("#fxMix summary"),"効果音 OFF");
  await p.click("#fxMix summary");
  await p.click("#castPreview");
  await p.waitForSelector(".fxLock");
  assert.equal(await p.locator(".fxLock").evaluate(el=>getComputedStyle(el).animationName),"fxStamp");
  await p.reload();await p.waitForSelector("#castPreview:enabled");
  assert.equal(await p.innerText("#fxMix summary"),"効果音 OFF");
  assert.equal(await p.innerText("#castMotion"),"演出 ON");
  await p.click("#castMotion");
  await p.emulateMedia({reducedMotion:"no-preference"});
  await p.reload();await p.waitForSelector("#castMotion:enabled");
  assert.equal(await p.innerText("#castMotion"),"演出 OFF");
  assert.deepEqual(errors,[]);
  console.log("BAN / PICK, team, batch, redraw, undo, blank, preview, motion, cleanup OK");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
