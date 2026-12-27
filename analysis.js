"use strict";
// Captures stay local. Only the admin studio can submit recognized decisions.
const Analysis=(()=>{
 let video,draw,scan,frame,context,screen,auto=false,timer,misses=0,previous="",track=Vision.tracker();
 let draft,areaPicks=[],images=new Map(),scene=0,phase="",overrides={},history=[],message="",generation=0;
 const reports=[];
 let sharing=false,areaHunter="",gameVotes=0,loadingVotes=0,lobbyVotes=0,armed=false,freeze=false;
 let outcome="",votes=0,heldResult=false,notice="",snapshot="",writePending=false;
 let spawn,recorded,expected,owned=[],removed={};
 // Glass also belongs to the opening load. Only an observed in-game HUD
 // can arm a return to the lobby. Keep the latch across a half update.
 let sawGame=false,returning=false,playedHalf;
 const studio=()=>admin&&Broadcast.active;
 function status(text){
  notice=text;
  if($("#readSync"))$("#readSync").textContent=text;
  const btn=$("#scanOpen");
  if(btn&&sharing){btn.title=text;btn.textContent=text.includes("確認")?"同期・要確認":"自動同期中";}
 }
 function evidence(force=false){
  const inArea=areaPicks.length>0,seen=draft?.picks||[];
  // In the split order, the following ban is also evidence that the previous picks are locked.
  const round=frame.m?.bp?Draft.round(frame.m.rules||Draft.base(),frame.i,frame.m.bo):null;
  const order=round?Draft.order(round):"ssSSsSsSH";
  let settled=0,slots=0,banIndex=0;
  for(const step of order){
   if(step==="S")slots++;
   if(step==="s"&&draft?.bans[0]?.[banIndex++])settled=slots;
  }
  if(["サバイバー天賦","サバイバー確定","ハンター天賦","天賦確定"].includes(draft?.phase))settled=4;
  const picks=labels.map((_,i)=>{
   const manual=overrides["p"+i];
   if(manual)return manual;
   if(i===4&&areaHunter)return areaHunter;
   if(!force&&!inArea&&i>=settled&&!draft?.locks?.[i])return "";
   return seen[i]||"";
  });
  if(inArea){
   const remaining=areaPicks.filter(name=>name&&!picks.includes(name));
   for(let j=0;j<4;j++)if(!picks[j])picks[j]=remaining.shift()||"";
  }
  const bans=[0,1].map(j=>Array.from({length:frame.round[j?"hunter":"survivor"]??draft?.bans[j].length??0},
    (_,k)=>overrides["b"+j+"-"+k]||draft?.bans[j][k]||""));
  const named=picks.map((name,i)=>!!name&&!overrides["p"+i]&&draft?.named?.[i]&&name===draft.picks[i]);
  return {map:overrides.map||draft?.map||"",picks,bans,named};
 }
 async function publish(escapes=null,force=false){
  if(!studio()||(!sharing&&!force)||writePending||busy)return;
  if(!frame?.m||frame.done||frame.judge)return status("要確認　管理画面で対戦を開始してください");
  if(!Room.online)return status("要確認　再接続待ち");
  if(freeze&&!force)return status("要確認　管理画面で取り消しがありました。解析画面で再開できます");
  const reading=evidence(force);
  const {m,i,k}=frame,id=context;
  const key=JSON.stringify([id,reading,escapes,m.sets[i]?.draft,m.sets[i]?.sidePlan]);
  if(!force&&key===snapshot)return;
  try{
   const copy=structuredClone(m);
   const result=CastSync.plan(copy,i,k,reading,escapes,owned);
   if(result.changed){
    writePending=true;
    expected=decisions(copy,i,k);
    const before=recorded;
    formBase=state;
    await commit(d=>{if(copy.fixed&&result.scored)Lineup.prepare(d,copy,i+1);d.matches[d.matches.length-1]=copy;},"");
    if(context===id&&expected===recorded)for(let j=0;j<5;j++){
     const name=expected["p"+j];
     if(name&&name!==before?.["p"+j]&&name===reading.picks[j]&&!overrides["p"+j])owned[j]=name;
    }
   }
   if(id!==context&&!result.scored)return;
   snapshot=key;
   if(result.scored)status(gameParts(m)[k]+"　"+escapes+"人脱出を登録しました");
   else status(result.reason?(result.reason.includes("待ち")?"同期中　":"要確認　")+result.reason:"管理・観戦画面に同期済み");
  }catch(err){status("要確認　"+err.message);}
  finally{writePending=false;expected=null;}
 }
 function switchTo(next,label){
  if(scene===next)return;
  if(next!==2&&next!==7)CastClock.reset();
  if(next!==7)spawn=null;
  scene=next;phase=label;
  draw();
 }
 function remember(data,canvas){
  const preview=document.createElement("canvas");preview.width=960;preview.height=Math.round(960*canvas.height/canvas.width);
  preview.getContext("2d").drawImage(canvas,0,0,preview.width,preview.height);
  reports.push({...data,preview,id:context});
 }
 function finishFrame(pixels,canvas,live,wide){
  let data=Vision.summary(pixels);
  if(wide&&(!data||CastSync.count(data.rows)===null))data=Vision.summary(wide.pixels);
  const count=data?CastSync.count(data.rows):null;
  if(count===null){outcome="";votes=0;return false;}
  const key=data.rows.slice(1).map(row=>row[0]).join("/");
  votes=key===outcome?votes+1:1;outcome=key;
  if(live&&votes<3)return true;
  if(heldResult&&!armed)return true;
  if(!heldResult){
   remember(data,canvas);heldResult=true;
   message=count+"人脱出　試合後分析で確認できます";
   draw();
  }
  if(live&&armed)publish(count);
  else if(sharing&&!armed)status("要確認　試合映像の確認前です。試合後分析から登録できます");
  return true;
 }
 let groups=[[],[]],group=0;
 const labels=["サバイバー 1","サバイバー 2","サバイバー 3","サバイバー 4","ハンター"];
 const talents={0:"フライホイール効果",3:"中治り",6:"危機一髪",9:"膝蓋腱反射"};
 function talentKeys(value){
  const keys=(value||"").normalize("NFKC").replace(/12/g,"0").replace(/[\s・,、/＋+]/g,"");
  return /^[0369]{1,2}$/.test(keys)?[...new Set(keys)]:[];
 }
 const heads=[
  ["残り暗号機数","板の破壊数","命中回数","恐怖の一撃回数","ダウン回数"],
  ["解読進捗 (%)","板命中回数","援助回数","治療回数","牽制 (秒)"]
 ];
 function reset(){
  CastClock.reset();
  spawn=null;
  areaHunter="";gameVotes=0;armed=false;freeze=false;snapshot="";outcome="";votes=0;
  draft=null;areaPicks=[];images.clear();scene=0;overrides={};history=[];phase="";
  lobbyVotes=loadingVotes=0;misses=0;previous="";track=Vision.tracker();generation++;
 }
 function decisions(m,i,k){
  const set=m?.sets[i],d=set?.details?.[k];
  const result={map:set?.map||""};
  for(const [j,p] of (d?.players||[]).entries())if(p.char)result["p"+j]=p.char;
  for(const [j,row] of [d?.banS,d?.banH].entries())
   for(const [n,name] of (row||"").split(/[、,，\n]+/).entries())if(name)result["b"+j+"-"+n]=name;
  for(const [j,value] of (set?.draft||[]).entries())result["step"+j]=value;
  return result;
 }
 function decorate(f,id){
  if(context!==id){
   if(context?.split("/")[0]!==id.split("/")[0]){
    groups=[[],[]];group=0;heldResult=false;sawGame=returning=false;
   }
   reset();context=id;frame=f;recorded=null;owned=[];
   if(screen?.open&&$("#localPrior"))priorControls();
  }
  const now=decisions(f.m,f.i,f.k);
  const local=expected&&JSON.stringify(now)===JSON.stringify(expected);
  if(recorded&&!local){
   for(const key of Object.keys(now))if(now[key]!==recorded[key])delete overrides[key];
   const edited=Object.keys(recorded).filter(key=>recorded[key]!==""&&recorded[key]!==now[key]);
   if(edited.length){
    // Clear both the painted draft and pending scanner votes. A still frame
    // of the deleted decision is not a new choice.
    const wasReading=freeze||auto||draft||spawn||Object.keys(overrides).length;
    if(!freeze)removed={};
    reset();owned=[];heldResult=false;
    for(const key of edited)if(!key.startsWith("step")&&!now[key])removed[key]=recorded[key];
    freeze=!!wasReading&&edited.some(key=>now[key]==null||now[key]==="");
    if(freeze)status("要確認　取り消しを反映しました。選び直すか、解析画面で読み取りを再開してください");
   }else if(freeze&&Object.keys(now).some(key=>now[key]!==recorded[key])){
    freeze=false;previous="";track=Vision.tracker();status("映像の確定待ち");
   }
  }
  recorded=local?expected:now;
  frame=f;
  if($("#resumeScan"))$("#resumeScan").hidden=!freeze;
  if(freeze)return f;
  if(returning){
   const awaitingScore=!!f.m&&!f.rows[playedHalf.i]?.halves[playedHalf.k];
   const nextHalf=f.i>playedHalf.i||f.i===playedHalf.i&&f.k>playedHalf.k;
   const nextDraft=!awaitingScore&&nextHalf&&!f.done&&!f.judge&&f.m?.bp&&Draft.read(f.m,f.i);
   if(!nextDraft||nextDraft.log.length<=nextDraft.start)return {...f,returning:true,awaitingScore};
   // A new administrator pick can precede the next captured game frame.
   returning=heldResult=false;scene=0;
  }
  if(scene===8)return {...f,lobby:true};
  if(heldResult&&armed&&!f.done&&!f.judge)return {...f,scene:6,awaitingScore:true};
  const localPrior=f.m?.bp?[]:groups[group];
  if(!scene&&!draft&&!areaPicks.length&&!Object.keys(overrides).length&&!localPrior.length)return f;
  // Area order can change after picks. Only fill unresolved slots with unassigned names.
  const picks=labels.map((_,i)=>{
   const saved=f.players[i]?.char;
   const fresh=draft?.named?.[i]&&draft.picks[i];
   if(overrides["p"+i])return overrides["p"+i];
   if(saved&&saved===owned[i]&&fresh&&!draft.picks.includes(saved)&&!f.players.some(p=>p.char===fresh))return fresh;
   return saved||(i===4&&areaHunter)||draft?.picks[i]||"";
  });
  const remaining=areaPicks.filter(name=>name&&!picks.includes(name));
  const map=overrides.map||f.map||draft?.map||"";
  const players=labels.map((_,i)=>{
   const char=picks[i]||(i<4&&remaining.shift())||"";
   const saved=f.players.find(p=>p?.char&&p.char===char)||f.players[i];
   return {char,name:saved?.name,persona:overrides["a"+i],symbols:i<4?images.get(char):undefined};
  });
  const bans=f.bans.map((a,j)=>{
   const found=draft?.bans[j]||[];
   const size=Math.max(a.length,found.length,f.round[j?"hunter":"survivor"]||0,overrides["size"+j]||0);
   return Array.from({length:size},(_,k)=>a[k]===Draft.blankBan?Draft.blankBan:overrides["b"+j+"-"+k]||a[k]||found[k]||"");
  });
  // The hunter reveal can precede registration. Never send this cue as a lock.
  const confirmed=scene===2?evidence().picks:[];
  if(scene===2&&draft?.named?.[4])confirmed[4]=draft.picks[4]; // visual cue only
  return {...f,map,players,bans,confirmed,localPrior,spawn,phase:phase||f.phase,last:phase?"":f.last,n:phase?null:f.n,scene};
 }
 function badge(p,slot,lineup=false){
  if(slot===4)return "";
  const text=typeof p?.persona==="string"?p.persona.trim():"";
  if(text==="なし")return "";
  if(!lineup)return text?'<span class="talentText">'+esc(text)+'</span>':"";
  const symbols=Array.isArray(p?.symbols)?p.symbols:[];
  const keys=text?talentKeys(text):symbols.map(s=>s.key).filter(k=>Object.hasOwn(talents,k));
  const content=keys.length?keys.map(k=>{
   const icon=symbols.find(s=>s.key===k)?.icon;
   const img=icon&&/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(icon)?
    '<span class="talentIcon" aria-hidden="true" style="background-image:url('+icon+')"></span>':"";
   return '<span class="talentName">'+img+'<span>'+talents[k].replace("効果","<wbr>効果")+'</span></span>';
  }).join(""):text?'<span class="talentName">'+esc(text)+'</span>':"";
  if(!content)return "";
  return '<div class="finalTalents"><strong>最終天賦</strong>'+content+'</div>';
 }
 function crop(canvas,box,offset){
  const c=document.createElement("canvas");c.width=54;c.height=54;
  const ctx=c.getContext("2d",{willReadFrequently:true});
  const height=box.h/2;
  ctx.drawImage(canvas,box.x,box.y+offset*height,box.w,height,0,0,54,54);
  return c.toDataURL();
 }
 function readTalents(canvas,icons){
  for(const box of icons){
   if(!box.name||icons.filter(o=>o.name===box.name).length!==1)continue;
   const found=box.talents||[];
   if(!found.length){images.delete(box.name);continue;}
   const old=images.get(box.name);
   if(old?.length===found.length&&found.every((m,i)=>m.key===old[i].key))continue;
   images.set(box.name,found.map(({key,offset})=>({key,icon:crop(canvas,box,offset)})));
  }
 }
 function capture(src,maxWidth=2048){
  const w=src.videoWidth||src.width,h=src.videoHeight||src.height;
  if(!w||!h)throw Error("映像が届いていません。先に観戦ウィンドウを選んでください。");
  const c=document.createElement("canvas"),ratio=Math.min(1,maxWidth/w,1400/h);
  c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
  const ctx=c.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(src,0,0,c.width,c.height);
  return {canvas:c,pixels:ctx.getImageData(0,0,c.width,c.height)};
 }
 function wideCopy(canvas){
  // Some capture tools stretch the wide spectator feed to fill a 16:9 window.
  if(Math.abs(canvas.width/canvas.height-16/9)>.045)return;
  const c=document.createElement("canvas");c.width=canvas.width;c.height=Math.round(c.width*935/1918);
  const ctx=c.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(canvas,0,0,c.width,c.height);
  return {canvas:c,pixels:ctx.getImageData(0,0,c.width,c.height)};
 }
 function inspect(src,live=false,quick=false){
  const observed=performance.now();
  if(!live)freeze=false;
  let {canvas,pixels}=capture(src,live&&scene===3?1280:2048);
  // During selection, keep the original-resolution marker positions current
  // between roster reads. Fall through immediately when the grid disappears.
  if(quick&&scene===7&&spawn&&areaPicks.length){
   const grid=Vision.grid(pixels);
   if(grid&&grid.cols===spawn.cols&&grid.rows===spawn.rows){
    spawn={...spawn,...grid,canvas};misses=0;draw();return true;
   }
  }
  const liveCue=live&&!freeze&&(sawGame||returning)?Vision.scene(pixels):null;
  if(liveCue==="loading")return returnToLobby();
  // Skip portrait OCR on an established match HUD, but keep scanning
  // for a new draft or a score summary as soon as that HUD disappears.
  if(liveCue==="game"&&scene===1&&sawGame&&!heldResult){
   if(sharing)publish();
   return true;
  }
  // Look for the game's own fracture before running expensive draft OCR.
  // Objective colours alone are also present on some green spawn maps.
  if(live&&scene===3&&!freeze){
   const cue=Vision.scene(pixels);
   if(cue==="glass"){
    armed=true;heldResult=false;switchTo(1,"試合中");message="試合表示中";return true;
   }
   if(cue==="loading"){gameVotes=0;return true;}
  }
  scan??=Vision.reader(Catalog);
  let res=scan(pixels,draft?.refs,!live,live&&(scene===7||scene===2));
  const wide=!res&&wideCopy(canvas);
  if(wide){
   res=scan(wide.pixels,draft?.refs,false);
   if(res)({canvas,pixels}=wide);
  }
  const resuming=freeze;
  if(resuming){
   // A changed selection can release the hold, but a stale frame cannot.
   if(res?.kind!=="draft"){track.pause();return false;}
   const stable=track(res);
   const keys=Object.keys(removed);
   if(!stable||!keys.length||!keys.every(key=>{
    if(key==="map")return stable.map&&stable.map!==removed.map;
    if(key[0]==="p")return stable.named?.[key[1]]&&!stable.picks.includes(removed[key]);
    const row=stable.bans[key[1]];
    return row?.[key.slice(3)]&&!row.includes(removed[key]);
   }))return false;
   freeze=false;status("選び直しを検出しました");
   res=stable;
  }
  // The custom room is a display cue only. Never publish its portraits or map.
  if(returning&&!res&&liveCue!=="game"&&liveCue!=="glass"){
   gameVotes=0;return true;
  }
  if(res?.kind==="lobby"){
   misses=gameVotes=loadingVotes=votes=0;
   if(++lobbyVotes>=(live?2:1)&&scene!==8){
    sawGame=false;
    track=Vision.tracker();previous="";armed=false;
    message="対戦ロビー　キャラ選択開始待ち";
    switchTo(8,"対戦待ち");
   }
   return true;
  }
  lobbyVotes=0;
  if(!res){
   if(live)track.pause();
   misses++;
   if(finishFrame(pixels,canvas,live,wide)){loadingVotes=gameVotes=0;return true;}
   if(scene===8&&misses>=2)switchTo(0,"");
   const cue=(liveCue??Vision.scene(pixels))||(wide&&Vision.scene(wide.pixels));
   if(live&&cue==="loading"&&sawGame)return returnToLobby();
   gameVotes=cue==="game"?gameVotes+1:0;
   loadingVotes=cue==="loading"?loadingVotes+1:0;
   if(cue==="glass"||gameVotes>=(live&&scene!==1?2:1)){
    returning=false;
    if(live&&cue==="game"&&!sawGame){
     sawGame=true;playedHalf={i:frame.i,k:frame.k};
    }
    armed=true;heldResult=false;
    switchTo(1,"試合中");
   }else if((scene===7&&misses>=(live&&loadingVotes<2?8:1))||([0,2,8].includes(scene)&&!heldResult&&loadingVotes>=(live?2:1))){
    // The manager may have entered the picks without a local draft scan.
    // Without a spawn grid, require positive loading cues even with 5 picks.
    switchTo(3,"編成紹介");
   }
   if(live&&armed&&!heldResult)publish();
   message=scene===1?"試合表示中":scene===3?"編成紹介":"BAN・PICK／エリア選択の映像を待っています";
   return scene===1||scene===3;
  }
  misses=gameVotes=loadingVotes=0;outcome="";votes=0;
  if(live&&!resuming){
   // Show the measured board on its first frame. Character identities and
   // changes to the tournament record still require consecutive readings.
   if(res.kind==="area"&&scene===2)readTalents(canvas,res.icons);
   const stable=track(res);
   if(!stable&&res.kind==="area"&&res.grid&&!heldResult){
    CastClock.observe(res,observed);
    spawn={...res.grid,canvas,checks:res.checks,names:res.icons.map(o=>o.name)};
    scene=7;phase=message="エリア選択";draw();return true;
   }
   res=stable;
   if(!res){message="候補を照合中…";return false;}
  }
  if(res.kind==="draft"&&(areaPicks.length||scene===1||heldResult))reset();
  sawGame=returning=false;
  CastClock.observe(res,observed,live);
  armed=true;heldResult=false;
  const key=JSON.stringify([res.kind,res.ready,res.hunter,res.locks,res.named,res.picks,res.bans,res.map,res.phase,res.conflicts,res.icons?.map(o=>[o.name,o.talents?.map(m=>m.key)])]);
  const waiting=res.kind==="draft"?res.picks.flatMap((name,j)=>!name&&!res.empty[j]?[j===4?"H":"S"+(j+1)]:[]):[];
  for(const key of Object.keys(res.conflicts||{})){
   if(key.startsWith("b")&&!overrides[key]&&frame.bans[key[1]]?.[key.slice(3)]!==Draft.blankBan)waiting.push((key[1]==="0"?"サバイバー":"ハンター")+"BAN "+(+key.slice(3)+1));
  }
  const status=waiting.length?"　要確認　"+waiting.join("・"):"　解析中";
  if(live&&previous===key&&scene===2&&res.kind==="draft"){message=phase+status;publish();return true;}
  if(res.kind==="draft"){
   spawn=null;
   areaHunter="";
   const changes=[];
   for(const [j,row] of res.bans.entries())row.forEach((v,k)=>{
    if(v&&v!==draft?.bans[j]?.[k])changes.push("BAN "+v);
   });
   res.picks.forEach((v,k)=>{if(v&&v!==draft?.picks[k])changes.push("PICK "+v);});
   if(changes.length){history.push(changes.join(" ・ "));if(history.length>60)history.shift();}
   draft=res;phase=res.phase;
  }else{
   const board=res.grid||res.viewport;
   spawn=board?{...board,canvas,checks:res.checks,names:res.icons.map(o=>o.name)}:null;
   if(res.icons.length)areaPicks=res.icons.map(o=>o.name);
   if(res.hunter)areaHunter=res.hunter;
   readTalents(canvas,res.icons);
   phase="エリア選択";
  }
  previous=key;
  // Keep the whole area map visible even after all four green checks appear.
  scene=res.kind==="area"?7:2;
  message=phase+(live?status:"　配信画面に反映しました。");
  draw();
  if(live)publish();
  return true;
 }
 function returnToLobby(){
  if(sawGame){
   // A loading screen changes only the broadcast. It supplies no score.
   sawGame=false;returning=true;heldResult=true;reset();
   message="試合終了　成績表示 → 次戦待機";draw();
  }
  return true;
 }
 function refresh(){
  if(!screen?.open)return;
  if(screen.querySelector("#readStatus")){
   $("#readStatus").textContent=message;
   if(!screen.querySelector("#adjust")?.contains(document.activeElement))adjust();
  }
 }
 function enable(flag){
  if(!flag)sharing=false;
  if(!flag&&scene===8)switchTo(0,"");
  auto=flag;clearInterval(timer);previous="";loadingVotes=gameVotes=misses=0;track=Vision.tracker();
  $("#scanOpen").textContent=flag?"自動解析中":"映像解析";
  $("#scanOpen").classList.toggle("reading",flag);
  $("#scanOpen").title="";
  let tick=0;
  if(flag)timer=setInterval(()=>{
   // Use the lightweight HUD check during a match so the return load is
   // detected promptly without running portrait recognition every time.
   const lateDraft=scene===2&&(draft?.picks[4]||draft?.picks.slice(0,4).filter(Boolean).length===4);
   const interval=scene===7||scene===3||lateDraft?1:scene===2||gameVotes===1||sawGame?2:4;
   if(++tick%interval)return;
   if(!video?.isConnected){clearInterval(timer);return;}
   if(!video.videoWidth||video.readyState<2){
    if(scene===8)switchTo(0,"");
    $("#scanOpen").textContent="映像待ち";track.pause();return;
   }
   if(screen?.querySelector("#scanFiles")?.disabled)return;
   const before=previous,was=message;
   try{inspect(video,true,tick%3!==0);}catch{message="映像を読み取れませんでした。";}
   if(before!==previous||was!==message||misses===3||(!misses&&$("#scanOpen").textContent==="映像待ち")){
    $("#scanOpen").textContent=sharing?(notice.includes("確認")?"同期・要確認":"自動同期中"):misses>=3&&scene!==1&&scene!==3?"映像待ち":message.includes("要確認")?"解析・要確認":"自動解析中";
    $("#scanOpen").title=sharing?notice:message;
    refresh();
   }
  },140);
 }
 function dialog(title,body){
  screen=document.createElement("dialog");screen.className="analysisPanel";
  screen.setAttribute("aria-label",title);
  screen.innerHTML='<div class="analysisHead"><h2>'+title+'</h2><button class="outline" id="analysisClose">閉じる</button></div>'+body;
  document.body.append(screen);
  const d=screen;
  d.onclose=()=>d.remove();
  $("#analysisClose").onclick=()=>d.close();
  d.showModal();
 }
 function sourceControls(multiple){
  return '<div class="analysisTools">'+(video?'<button class="gold" id="fromVideo">今の映像を読む</button>':"")+
   '<button class="outline" id="fromImage">画像を選ぶ'+(multiple?"（複数可）":"")+'</button><input id="scanFiles" type="file" accept="image/png,image/jpeg,image/webp" hidden '+(multiple?"multiple":"")+'></div>';
 }
 function sources(fn,done){
  const d=screen,files=$("#scanFiles");
  const error=msg=>d.querySelector(".readMessage").textContent=msg;
  if(video)$("#fromVideo").onclick=()=>{try{done(+fn(video),1);}catch(e){error(e.message);}};
  $("#fromImage").onclick=()=>files.click();
  files.onchange=async()=>{
   const list=Array.from(files.files).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
   files.value="";files.disabled=true;
   let read=0,rev=generation;
   const stale=()=>!d.open||(d.querySelector("#adjust")&&generation!==rev);
   try{
    for(const file of list){
     if(stale())return;
     error("画像を読み取り中…");
     let bitmap;
     try{
      bitmap=await createImageBitmap(file);
      if(stale())return;
      read+=Number(fn(bitmap));rev=generation;
     }catch{error("画像を読み取れませんでした。");}
     finally{bitmap?.close();}
    }
    if(d.open)done(read,list.length);
   }finally{files.disabled=false;}
  };
 }
 function adjust(){
  const panel=$("#adjust");
  const view=decorate(frame,context);
  const f={...view,players:labels.map((_,i)=>view.players[i]||{})};
  const open=panel.querySelector("details")?.open;
  function choice(id,items,detected,saved){
   if(id.startsWith("b")&&saved===Draft.blankBan)return '<span>空白（管理画面で確定）</span>';
   const clash=draft?.conflicts?.[id];

   return '<select aria-label="'+esc(id==='map'?'マップ':id.startsWith("b")?'BAN':'PICK')+'" data-field="'+id+'"><option value="">'+esc(saved?'管理入力　'+saved:detected?'自動　'+detected:'未検出')+'</option>'+
    items.map(o=>'<option '+(o.name===overrides[id]?'selected':'')+'>'+esc(o.name)+'</option>').join("")+'</select>'+
    (clash&&!overrides[id]?'<small>要確認　画像 '+esc(clash.face)+' ／ 文字 '+esc(clash.text)+'</small>':"")+
    (saved&&detected&&saved!==detected?'<small>映像では '+esc(detected)+'</small>':"");
  }
  const role=j=>j?Catalog.hunter:Catalog.survivor;
  function talentField(i){
   if(i===4)return "";
   const value=overrides["a"+i]||"",keys=talentKeys(value);
   const detected=f.players[i].symbols?.map(s=>talents[s.key]).join("・");
   const buttons=Object.entries(talents).map(([key,name])=>
    '<button type="button" data-talent="'+key+'" aria-pressed="'+keys.includes(key)+'">'+name+'</button>').join("");
   return '<div class="talentField"><div class="iconField">'+
    '<input aria-label="'+labels[i]+'の人格" data-field="a'+i+'" value="'+esc(value)+'" maxlength="18" placeholder="'+(detected||'最終天賦（例 36）')+'">'+
    '<button type="button" data-talent="なし">なし</button><button type="button" data-talent="">自動</button></div><div class="talentChoices">'+buttons+'</div></div>';
  }
  const need=[];
  if(f.players.some((p,i)=>p.char&&f.players.slice(0,i).some(o=>o.char===p.char)))need.push("PICKの重複");
  if(f.players.some((p,i)=>p.char&&f.bans[+(i===4)].includes(p.char)))need.push("BANとPICKの重複");
  if(!f.m||f.sv==null)need.push("チームと陣営");
  if(!f.map)need.push("マップ");
  if(f.players.filter(p=>p.char).length<5)need.push("未検出のPICK");
  if(f.bans.some(a=>a.includes("")))need.push("空きBAN枠");
  panel.innerHTML='<p class="readSummary">'+(need.length?"未確定　"+need.join(" ／ "):"マップ・編成・BAN枠を確認してください")+'</p>'+
   '<div class="readLine"><b>マップ</b><div>'+choice("map",Catalog.map,draft?.map,frame.map)+'</div></div>'+
   '<p>最終天賦はサバイバーごとに0〜2個。「なし」で非表示、「自動」で映像からの読み取りに戻ります。数字の「0」はフライホイール効果です。</p>'+
   labels.map((name,i)=>'<div class="readLine talentRow"><b>'+name+'</b><div>'+choice("p"+i,role(i===4),(i===4&&areaHunter)||draft?.picks[i]||(overrides["p"+i]?"":f.players[i].char),frame.players[i]?.char)+'</div>'+talentField(i)+'</div>').join("")+
   f.bans.map((row,j)=>'<div class="readBans"><b>'+(j?"ハンター":"サバイバー")+' BAN</b>'+row.map((v,k)=>'<div>'+choice("b"+j+"-"+k,role(j),draft?.bans[j][k],frame.bans[j][k])+'</div>').join("")+(row.length<10?'<button class="text" data-more="'+j+'">＋ 枠を追加</button>':"")+'</div>').join("")+
   (history.length?'<details '+(open?'open':'')+'><summary>読み取り順（同時に映ったものは同じ行）</summary><ol>'+history.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ol></details>':"");
  panel.oninput=e=>{
   const key=e.target.dataset.field;if(!key)return;
   if(freeze&&!key.startsWith("a")){freeze=false;status("手動で再開しました");}
   if(key.startsWith("a")){
    const keys=talentKeys(e.target.value);
    for(const b of e.target.closest(".talentField").querySelectorAll(".talentChoices button"))
     b.setAttribute("aria-pressed",keys.includes(b.dataset.talent));
   }
   if(e.target.value)overrides[key]=e.target.value;else delete overrides[key];
   draw();
  };
  panel.onchange=e=>{if(e.target.tagName==="SELECT")adjust();};
  panel.onclick=e=>{
   const talent=e.target.dataset.talent;
   if(talent!=null){
    const input=e.target.closest(".talentField").querySelector("input"),keys=talentKeys(input.value);
    input.value=!talent||talent==="なし"?talent:(keys.includes(talent)?keys.filter(k=>k!==talent):[...keys,talent].slice(-2)).join("")||"なし";
    input.dispatchEvent(new Event("input",{bubbles:true}));
    return;
   }
   const j=e.target.dataset.more;
   if(j!=null){overrides["size"+j]=f.bans[j].length+1;adjust();draw();}
  };
 }
 // A stand-alone video has no reliable team IDs. Keep the two ways
 // of assigning sides separate, and never infer a ban from a hover.
 function priorControls(){
  const el=$("#localPrior");
  if(!el)return;
  if(frame.m?.bp){
   el.onclick=el.onchange=null;
   el.innerHTML="<p>グローバルBANは管理画面のルールと過去の確定PICKから、現在の陣営に合わせて表示します。</p>";
   return;
  }
  const rows=groups[group];
  const options=(items,value)=>'<option value="">未登録</option>'+items.map(c=>'<option '+(c.name===value?'selected':'')+'>'+esc(c.name)+'</option>').join("");
  el.innerHTML='<p>対戦に連動していないため、過去のPICKをこのタブだけに登録できます。サバイバー側のチームで履歴を切り替えてください。</p>'+
   '<label>サバイバー側 <select id="priorTeam"><option value="0">チーム A</option><option value="1">チーム B</option></select></label>'+
   rows.map(({set,chars},j)=>'<div class="priorFields"><b>S'+set+'</b>'+labels.map((label,k)=>
    '<select aria-label="S'+set+' '+label+'" data-row="'+j+'" data-col="'+k+'">'+options(k===4?Catalog.hunter:Catalog.survivor,chars[k])+'</select>').join("")+
    '<button class="text" data-remove="'+j+'">削除</button></div>').join("")+
   (rows.length<9?'<div class="analysisTools"><button class="outline" id="addPrior">空のセットを追加</button><button class="outline" id="copyPrior">今のPICKを追加</button></div>':"")+
   '<p>左上にサバイバー4人、右上にハンター1人が出ます。鍵は未登録です。読み取りのリセット後も履歴は残ります。</p>';
  $("#priorTeam").value=group;
  el.onchange=e=>{
   const {row,col}=e.target.dataset;
   if(row!=null)rows[row].chars[col]=e.target.value;
   else if(e.target.id==="priorTeam"){group=Number(e.target.value);priorControls();}
   draw();
  };
  el.onclick=e=>{
   const remove=e.target.dataset.remove;
   if(remove!=null)rows.splice(+remove,1);
   else if(["addPrior","copyPrior"].includes(e.target.id)){
    const players=decorate(frame,context).players;
    const set=Array.from({length:9},(_,i)=>i+1).find(n=>!rows.some(r=>r.set===n));
    if(!set)return;
    rows.push({set,chars:labels.map((_,i)=>e.target.id==="copyPrior"?players[i]?.char||"":"")});
    rows.sort((a,b)=>a.set-b.set);
   }else return;
   priorControls();draw();
  };
 }
 function settings(){
  dialog("BAN・PICK 映像解析",'<label class="scanToggle"><input type="checkbox" id="autoScan" '+(auto?"checked":"")+'> 観戦映像を自動で読む</label>'+
   (studio()?'<label class="scanToggle"><input id="syncScan" type="checkbox" '+(sharing?'checked':'')+'> 管理・観戦画面に自動登録</label>'+
    '<p>最新の対戦が対象です。BAN・PICKを共有します。'+(Score.manual(frame?.m?.rules)?'この配点では結果を管理画面で入力してください。':'4人の脱出状況から得点を共有します。')+'結果登録後は次の試合へ進みます。解析を担当するPCだけでオンにしてください。</p><div class="readSummary" id="readSync" role="status"></div>':
    '<p class="readSummary">閲覧専用です。大会に自動登録するには管理画面の「配信・同期」から開いてください。</p>')+
   '<p>「自動」ではエリア選択を専用マップで映し、ロード中に編成と人格を紹介します。試合後は結果から次戦予告に切り替わります。数字キーで 4 編成紹介 ／ 2 試合 ／ 1 自動。</p>'+
   '<button id="resumeScan" class="gold" '+(freeze?"":"hidden")+'>取り消し後の読み取りを再開</button>'+
   '<div id="clockControls"></div>'+sourceControls(true)+'<p class="readMessage" id="readStatus" role="status"></p><details class="priorControls"><summary>グローバルBANの履歴</summary><div id="localPrior"></div></details><div id="adjust"></div>'+
   '<p>チーム・陣営とマップBANは管理画面で設定します。マップPICKは認識できた場合のみ同期します。設定と異なるBANや未検出の枠は管理画面で補ってください。</p>'+
   '<p>エリア選択で読み取れたサバイバーの最終天賦を編成紹介に表示します。最終天賦と画像は配信中のこのタブ内だけで扱います。</p>'+
   (studio()?'<button id="sendDraft" class="gold">表示中のBAN・PICKを登録</button> ':"")+
   '<button id="clearScan" class="outline">読み取りと修正をリセット</button>');
  CastClock.controls($("#clockControls"));
  priorControls();
  $("#resumeScan").onclick=()=>{freeze=false;status("映像の確定待ち");$("#resumeScan").hidden=true;enable(true);$("#autoScan").checked=true;};
  if(studio()){
   status(notice||"自動登録はオフです。オンにすると映像解析も開始します。");
   $("#syncScan").onchange=e=>{
    sharing=e.target.checked;freeze=false;snapshot="";
    if(sharing){$("#autoScan").checked=true;enable(true);status("映像の確定待ち");}
    else{status("自動登録はオフです");$("#scanOpen").textContent=auto?"自動解析中":"映像解析";}
   };
   $("#sendDraft").onclick=()=>{freeze=false;publish(null,true);};
  }
  $("#autoScan").onchange=e=>{enable(e.target.checked);
   if(!auto&&studio()){$("#syncScan").checked=false;status("自動登録はオフです");}
   message=auto?"映像を待っています。":"自動解析を止めました。表示は維持します。";refresh();};
  $("#clearScan").onclick=()=>{reset();heldResult=sawGame=returning=false;draw();message="リセットしました。";refresh();};
  sources(src=>inspect(src),(n,m)=>{message=n+" / "+m+" 枚を認識　"+message;refresh();});
  refresh();
 }

 function analysis(){
  dialog("試合後分析",'<p>脱出状況・演繹点の画面、または「データ」の表を読み込めます。画像ごとに別の記録を作り、このタブを閉じるまで保持します。</p>'+
   sourceControls(true)+'<p class="readMessage" role="status">勝敗の文字だけでは脱出人数を決められません。数値の出た画面を使ってください。</p>'+
   '<div id="reportBody"></div>');
  function read(src){
   const {canvas,pixels}=capture(src),wide=wideCopy(canvas);
   const data=Vision.result(pixels)||(wide&&Vision.result(wide.pixels));
   if(!data)return false;
   remember(data,canvas);
   return true;
  }
  sources(read,(n,m)=>{
   screen.querySelector(".readMessage").textContent=n+" / "+m+" 枚を認識　"+(n===m?"元画像と照合し、誤読は表で修正してください。":"読めない画像は追加していません。ゲーム画面全体が映った画像を使ってください。");
   show(reports.length-1);
  });
  function show(j){
   const data=reports[j],body=$("#reportBody");
   if(!data){body.innerHTML="";return;}
   const summary=data.kind==="summary",rows=data.rows;
   const titles=(i)=>summary?["結果","演繹点"]:heads[+!!i];
   function field(i,k,v){
    const attr=' data-i="'+i+'" data-k="'+k+'" aria-label="'+(i?"S"+i:"H")+' '+titles(i)[k]+'"';
    if(summary&&!k)return i?'<select'+attr+'>'+["","脱出","行方不明"].map(s=>'<option value="'+s+'" '+(v===s?'selected':'')+'>'+(s||"要確認")+'</option>').join("")+'</select>':"―";
    return '<input'+attr+' inputmode="numeric" maxlength="6" value="'+esc(v)+'" placeholder="要確認">';
   }
   let table='<table>';
   rows.forEach((row,i)=>{
    if(!i||(!summary&&i===1))table+='<tr><th>表示順</th>'+titles(i).map(x=>'<th>'+x+'</th>').join("")+'</tr>';
    table+='<tr><th>'+(i?"サバイバー "+i:"ハンター")+'</th>'+row.map((v,k)=>'<td>'+field(i,k,v)+'</td>').join("")+'</tr>';
   });
   body.innerHTML='<div class="analysisTools"><select id="pickReport" aria-label="分析する画像">'+reports.map((o,i)=>'<option value="'+i+'" '+(i===j?"selected":"")+'>'+pad(i+1)+'　'+(o.kind==="summary"?"試合結果":"詳細データ")+'</option>').join("")+'</select><button class="outline" id="exportStats">CSVを保存</button><button class="text" id="deleteStats">この記録を削除</button></div>'+
    '<div class="readSummary" id="reportMetrics"></div><div class="readTable">'+table+'</table></div>'+
    '<p>空欄は要確認です。「-」は画面の横線を表し、0と区別します。表示順はこの画像内の順番です。手動で読み込んだ画像は自動登録されません。</p>'+
    (summary&&studio()&&frame.m&&!Score.manual(frame.m.rules)&&!frame.done&&!frame.judge&&data.id===context?
     '<button class="gold" id="registerScore">'+stageName(frame.m,frame.i,frame.k)+' の脱出人数を登録</button><p id="scoreMessage" role="status"></p>':"")+
    '<details><summary>元画像を確認する</summary></details>';
   body.querySelector("details").append(data.preview);
   function calculate(){
    const players=rows.slice(1);
    let text;
    if(summary){
     const n=players.filter(row=>row[0]==="脱出").length;
     const rules=frame?.m?.rules;
     const score=Score.manual(rules)?null:Score.half({first:0,halves:[n]},0,rules);
     text=players.every(row=>row[0])?n+"人脱出 ・ "+(4-n)+"人脱落　"+(score?
      "サバイバー "+score[0]+" 対 "+score[1]+" ハンター"+(rules?"（現在の配点）":"（標準配点）"):
      Score.label(rules)+"　管理画面で結果を入力してください"):"脱出状況を確認してください";
     if(players.every(row=>/^\d+$/.test(row[1])))text+="　／　サバイバー最高 "+Math.max(...players.map(row=>+row[1]))+" 点";
    }else{
     const total=(k,suffix)=>{
      const values=players.map(row=>row[k]).filter(x=>/^\d+$/.test(x));
      return values.length?values.reduce((s,x)=>s+Number(x),0)+suffix+"（"+values.length+"人分）":"―";
     };
     text="解読合計 "+total(0,"%")+"　／　牽制合計 "+total(4,"秒");
    }
    $("#reportMetrics").textContent=text;
   }
   body.oninput=e=>{
    const {i,k}=e.target.dataset;if(i==null)return;
    const v=e.target.value;
    if(!summary||k!=="0")e.target.value=v==="-"?v:v.replace(/\D/g,"");
    rows[i][k]=e.target.value;calculate();
   };
   if($("#registerScore"))$("#registerScore").onclick=async e=>{
    const btn=e.target,msg=$("#scoreMessage"),n=CastSync.count(rows);
    if(n===null){msg.textContent="先に4人分の脱出状況を確認してください。";return;}
    if(data.id!==context||frame.done||frame.judge){msg.textContent="試合が進んだため登録を中止しました。";return;}
    btn.disabled=true;
    await publish(n,true);
    msg.textContent=notice;
    btn.disabled=data.id!==context||frame.done||frame.judge;
   };
   $("#pickReport").onchange=e=>show(+e.target.value);
   $("#deleteStats").onclick=()=>{reports.splice(j,1);show(Math.min(j,reports.length-1));};
   $("#exportStats").onclick=()=>{
    const csv=[["表示順","項目","数値・結果"]];
    rows.forEach((row,i)=>row.forEach((v,k)=>{
     if(summary&&!i&&!k)return;
     csv.push([i?"サバイバー "+i:"ハンター",titles(i)[k],v]);
    }));
    const url=URL.createObjectURL(new Blob(["\ufeff"+csv.map(row=>row.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="試合後分析-"+pad(j+1)+"-"+data.kind+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
   };
   calculate();
  }
  show(reports.length-1);
 }
 function mount(v,paint){
  video=v;draw=paint;
  $("#scanOpen").onclick=settings;
  $("#statsOpen").onclick=analysis;
 }
 return {mount,decorate,badge,analysis};
})();
