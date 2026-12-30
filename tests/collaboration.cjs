// Run with Playwright and Chrome. All requests, including database writes, stay inside the test.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",headless:true});
 try{
  const origin="https://cup.test/",keys=["A".repeat(22),"B".repeat(22)];
  const errors=[];
  let record=null,writes=0,conflicts=0,hold=false,queue=[];
  function reply(body){
   const editor=body.access_key===keys[0],rev=record?.rev??0;
   if(body.proposed){
    if(!editor)return {status:"denied"};
    if(rev!==body.seen){conflicts++;return {status:"conflict",data:record,rev,editor};}
    writes++;record=body.proposed;
   }
   return {status:"ok",editor,links:editor?keys:null,rev:record?.rev??0,data:!body.proposed&&body.seen!==rev?record:null};
  }
  async function open(role,mobile=false,cast=false){
   const ctx=await browser.newContext({viewport:mobile?{width:375,height:812}:{width:1280,height:840}});
   const p=await ctx.newPage();p.setDefaultTimeout(7500);
   p.on("pageerror",e=>errors.push(e.message));
   await ctx.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname==="/rest/v1/rpc/manor_sync"){
     const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
     if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
     const body=req.postDataJSON();
     if(hold&&body.proposed)await new Promise(resolve=>{
      queue.push(resolve);
      if(queue.length===2){hold=false;queue.splice(0).forEach(done=>done());}
     });
     return route.fulfill({json:reply(body),headers});
    }
    if(url.origin!==origin.slice(0,-1))return route.abort();
    const file=path.join(root,url.pathname==="/"?"/index.html":url.pathname);
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   });
   await p.goto(origin+(cast?"?view=cast":"")+"#~"+keys[role]);await p.waitForSelector(cast?"#castStage":".lobby");
   return p;
  }
  const [a,b,v]=await Promise.all([open(0),open(0,true),open(1,true)]);
  const click=(p,act)=>p.locator('[data-act="'+act+'"]:visible').first().click();
  const submit=p=>p.locator("dialog [type=submit]").click();
  const wait=async(p,n)=>p.waitForFunction(n=>state.rev>=n,n);
  const settled=p=>p.waitForFunction(()=>!busy);
  const together=async f=>{hold=true;await Promise.all([f(a),f(b)]);await Promise.all([settled(a),settled(b)]);assert(!hold);};
  const sync=async()=>Promise.all([a,b,v].map(p=>wait(p,record.rev)));
  assert.equal(await v.locator("[data-act=new],[data-act=settings],[data-act=share]").count(),0);
  async function create(bp){
   await click(a,"new");await a.fill("[name=t0]","青");await a.fill("[name=t1]","赤");
   await a.selectOption("[name=bp]",bp);await submit(a);await settled(a);await sync();
  }
  async function fields(p){
   await click(p,"input");await p.locator("dialog details summary").first().click();
  }
  await create("0");
  await Promise.all([fields(a),fields(b)]);
  await a.fill('[name="p0-0"]',"花");await b.fill('[name="p0-1"]',"月");
  await together(submit);await sync();
  const players=()=>record.matches[0].sets[0].details[0].players;
  assert.deepEqual(players().slice(0,2).map(p=>p.name),["花","月"]);
  console.log("independent player fields ok");
  await Promise.all([fields(a),fields(b)]);
  await a.fill('[name="p0-0"]',"風");await b.fill('[name="p0-0"]',"雪");
  const before=writes;
  await together(submit);await sync();assert.equal(writes,before+1);
  const loser=await a.locator("dialog[open]").count()?a:b;
  assert.match(await loser.innerText(".error"),/他の管理者/);
  assert.notEqual(await loser.inputValue('[name="p0-0"]'),players()[0].name);
  await loser.keyboard.press("Escape");
  console.log("same player conflict retained input");
  await Promise.all([fields(a),fields(b)]);
  await a.fill('[name="p0-2"]',"星");await b.fill('[name="p0-3"]',"海");
  await submit(a);await settled(a);await sync();
  assert.equal(await b.inputValue('[name="p0-3"]'),"海");
  assert.equal(await b.locator('#players option[value="星"]').count(),1);
  await submit(b);await settled(b);await sync();
  assert.deepEqual(players().slice(2,4).map(p=>p.name),["星","海"]);
  console.log("live suggestions and pending form ok");
  await create("1");
  const blank='[data-act=selectBP][data-value="空白"]';
  assert.equal(await v.locator(blank).count(),0);
  await a.click(blank);await settled(a);await sync();
  assert.match(await v.innerText(".mapRow"),/マップ BAN\s+空白/);
  await b.click(blank);await settled(b);await sync();
  assert.equal(await a.locator(blank).count(),0);
  assert.deepEqual(record.matches[1].sets[0].draft,["空白","空白"]);
  for(let j=0;j<2;j++){await click(a,"undoBP");await settled(a);await sync();}
  console.log("blank bans, viewer and undo ok");
  await together(p=>p.locator('[data-act=selectBP]:enabled').nth(p===a?0:1).click());
  await sync();assert.equal(record.matches[1].sets[0].draft.length,1);
  assert.equal(await v.locator("[data-act=selectBP]").count(),0);
  console.log("draft conflict ok");
  const priorUndo=writes;
  await together(p=>click(p,"undoBP"));
  assert.equal(writes,priorUndo+1);await sync();
  assert.equal(record.matches[1].sets[0].draft.length,0);
  await click(a,"rename");await click(b,"settings");
  await a.fill("[name=title]","秋の杯");
  await b.locator(".gallery label").nth(1).click();
  await together(submit);await sync();
  assert.equal(record.title,"秋の杯");assert.equal(record.art,7);
  await v.reload();await wait(v,record.rev);
  assert.equal(await v.innerText("h1"),record.title);
  const arts=[];
  for(const i of [0,1,2,0]){
   await a.locator("nav a").nth(i).click();
   await a.waitForFunction(i=>document.querySelectorAll("nav a")[i].hasAttribute("aria-current"),i);
   arts.push(await a.getAttribute("#hero","data-art"));
  }
  assert.equal(new Set(arts).size,3);assert.equal(arts[0],arts[3]);
  await click(a,"new");await a.fill("[name=t0]","青組");await a.fill("[name=t1]","赤組");
  await a.selectOption("[name=bp]","1");await a.selectOption("[name=sidePlan]","0");
  await a.locator(".rosterForm summary").click();
  await a.fill("[name=roster0]","空\n花\n星\n月\n雪");await a.fill("[name=roster1]","波\n海");
  await submit(a);await settled(a);
  const cast=await open(1,false,true);
  assert.match(await cast.innerText(".mapShow"),/青組/);
  assert.match(await cast.innerText(".mapRosters"),/雪/);
  await cast.keyboard.press("7");assert.match(await cast.innerText(".castWaiting"),/雪/);
  await cast.keyboard.press("8");assert.equal(await cast.locator(".mapCard").count(),9);
  await cast.keyboard.press("1");
  const step=async()=>{await a.locator("[data-act=selectBP]:enabled").first().click();await settled(a);};
  for(let j=0;j<3;j++)await step();
  const choose=async(j,label)=>{await a.selectOption('[data-seat="'+j+'"]',{label});await settled(a);};
  await choose(0,"空");await choose(1,"星");await choose(1,"空");await choose(4,"波");
  for(let j=0;j<9;j++)await step();
  await Promise.all([wait(cast,record.rev),wait(v,record.rev)]);
  const round=()=>record.matches.at(-1).sets[0];
  assert.deepEqual(round().details[0].players.map(p=>p.name),["星","空","","","波"]);
  assert.match(await v.innerText(".seatPanel"),/星/);
  assert.equal(await v.locator("[data-seat]").count(),0);
  await cast.keyboard.press("3");assert.match(await cast.innerText(".onHunter .onLabel"),/波/);
  await cast.keyboard.press("4");assert.match(await cast.innerText(".onLineup"),/星/);
  await cast.keyboard.press("2");assert.match(await cast.innerText(".liveNames"),/空/);
  await click(a,"input");await a.locator('[name=n0][value="2"]').evaluate(el=>el.click());
  await submit(a);await settled(a);await choose(4,"星");await wait(cast,record.rev);
  assert.equal(round().details[0].players[0].name,"星");
  assert.equal(round().details[1].players[4].name,"星");
  await cast.keyboard.press("3");assert.match(await cast.innerText(".onHunter .onLabel"),/星/);
  await click(a,"upNext");
  await a.fill("[name=next0]","赤組");await a.fill("[name=next1]","青組");
  await a.locator(".rosterForm summary").click();
  assert.equal(await a.inputValue("[name=roster0]"),"波\n海");
  await submit(a);await settled(a);
  await click(a,"new");await a.fill("[name=t0]","別チーム");
  assert.equal(await a.inputValue("[name=roster0]"),"");
  await a.keyboard.press("Escape");
  console.log("map, rosters, seat swap, cast, viewer and cross-role handoff ok");
  await click(a,"new");await a.selectOption("[name=bp]","0");await a.selectOption("[name=bo]","1");
  await a.locator(".editTabs [data-tab='3']").click();
  await a.click('[data-score=chairs]');await a.fill("[data-chair]","2");
  await a.locator(".editTabs [data-tab='0']").click();
  await a.fill("[name=t0]","青");await a.fill("[name=t1]","赤");
  await submit(a);await settled(a);await sync();
  await click(b,"input");
  await b.selectOption("[name=first]","1");
  await b.fill("[name=n0]","5");await b.locator("[data-step='1']").first().click();
  assert.match(await b.innerText("#pt0"),/青\s+12/);
  await submit(b);await settled(b);await sync();
  assert.deepEqual(round().halves,[6,-1]);
  await click(a,"input");await a.fill("[name=n1]","0");await submit(a);await settled(a);
  await Promise.all([wait(v,record.rev),wait(cast,record.rev)]);
  assert.deepEqual(round().halves,[6,0]);
  assert.match(await v.innerText(".total"),/12\s*合計得点\s*0/);
  await cast.keyboard.press("5");
  assert.match(await cast.innerText(".onRow"),/12/);
  assert.match(await cast.innerText(".onResultTeam.club0 small"),/吊り 6 回 × 2 点/);
  await click(v,"detail");
  assert.match(await v.innerText("dialog"),/6回吊り/);
  assert.doesNotMatch(await v.innerText("dialog"),/人脱出|捕獲/);
  console.log("chair-only scores, side reversal, mobile, cast and viewer ok");
  await click(a,"new");await a.selectOption("[name=format]","fixed");
  await a.selectOption("[name=bo]","2");await a.selectOption("[name=bp]","0");
  await a.fill("[name=t0]","");await a.fill("[name=t1]","最強ハンター");
  await a.locator(".rosterForm summary").click();
  await a.fill("[name=roster0]","春\n夏\n秋\n冬");await a.fill("[name=roster1]","");
  await a.locator('.editTabs [data-tab="3"]').click();await a.click('[data-score="chairs"]');
  await a.locator('.editTabs [data-tab="0"]').click();await a.fill("[name=goal]","12");
  await submit(a);await settled(a);await sync();
  await click(a,"editMatch");assert.equal(await a.inputValue("[name=format]"),"fixed");
  assert(await a.isEnabled("[name=bo]"));await a.keyboard.press("Escape");
  for(const [i,n] of [7,4].entries()){
   const set=record.matches.at(-1).sets[i];
   assert.deepEqual(set.details[0].players.map(p=>p.name),["春","夏","秋","冬","最強ハンター"]);
   await click(a,"input");assert.equal(await a.locator("dialog [name=n1]").count(),0);
   await a.fill("[name=n0]",String(n));await submit(a);await settled(a);
   await Promise.all([wait(v,record.rev),wait(cast,record.rev)]);
  }
  assert.match(await v.innerText(".verdict"),/挑戦者 の勝利/);
  assert.match(await cast.innerText(".onResultTeam.club0"),/WIN/);
  assert.match(await cast.innerText(".onResultTeam.club1"),/11/);
  assert.doesNotMatch(await cast.innerText(".onResults"),/前半|後半/);
  console.log("fixed 4v1, automatic roster carry, custom goal, cast and viewer ok");
  await click(a,"new");await a.fill("[name=t0]","左");await a.fill("[name=t1]","右");
  await a.selectOption("[name=victory]","points");await a.selectOption("[name=bo]","2");
  await a.selectOption("[name=bp]","1");await a.selectOption("[name=sidePlan]","1");
  await a.selectOption('[data-rule="global"]',"off");await a.selectOption('[data-rule="hunterGlobal"]',"all");
  const tab=id=>a.locator('.editTabs [data-tab="'+id+'"]').click();
  await tab(5);assert.equal(await a.locator("[data-schedule]").count(),2);
  await a.selectOption('[data-schedule="0"]',"湖景村");await a.selectOption('[data-schedule="1"]',"赤の教会");
  await tab(2);assert.equal(await a.locator("[data-round]").count(),2);
  assert.equal(await a.locator('[data-count="map"]').count(),0);
  await submit(a);await settled(a);await sync();
  assert.deepEqual(record.matches.at(-1).sets.map(s=>s.map),["湖景村","赤の教会"]);
  assert.match(await v.innerText(".draftTop"),/サバイバー BAN/);
  assert.match(await v.innerText(".mapRow"),/湖景村/);
  await click(a,"editMatch");assert.equal(await a.inputValue('[data-rule="global"]'),"off");
  assert.equal(await a.inputValue('[data-rule="hunterGlobal"]'),"all");
  await a.selectOption("[name=bp]","0");await submit(a);await settled(a);
  for(const map of ["湖景村","赤の教会"]){
   await click(a,"input");assert.equal(await a.inputValue('[name=map]'),map);
   assert(!await a.isEditable('[name=map]'));
   await a.locator('[name=n0][value="4"]').evaluate(el=>el.click());
   await a.locator('[name=n1][value="0"]').evaluate(el=>el.click());
   await submit(a);await settled(a);
  }
  await sync();await wait(cast,record.rev);
  assert.match(await v.innerText(".verdict"),/左 の勝利/);
  assert.equal(await v.innerText(".score span:first-child"),"20");
  assert.match(await cast.innerText(".onResultTeam.club0"),/20/);
  console.log("preset maps, split global bans and cumulative regular sets ok");
  assert(conflicts>=4);assert.deepEqual(errors,[]);
  console.log({writes,conflicts,arts});
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
