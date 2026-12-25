"use strict";
const Broadcast=(()=>{
 const mode=document.documentElement.dataset.cast;
 const active=!!mode,overlay=mode==="overlay";
 let stream,stage,video,board,observer;
 const cut=(v,n)=>Array.from(String(v||"")).slice(0,n).join("");
 const line=(v,n)=>esc(Array.from(String(v||"")).length>n?cut(v,n-1)+"…":v);
 const smaller=(v,n)=>Array.from(String(v||"")).length>n?" small":"";
 const roleName={map:"マップ",side:"",survivor:"サバイバー",hunter:"ハンター"};
 function art(name){
  const c=imageFor(name);
  return c?.portrait?`<img referrerpolicy="no-referrer" alt="" src="${esc(c.portrait)}" data-icon="${esc(c.src)}">`:picture(name);
 }
 if(active)document.addEventListener("error",e=>{
  const img=e.target;
  if(!img.dataset?.icon)return;
  img.src=img.dataset.icon;
  delete img.dataset.icon;
  img.hidden=false;
 },true);
 function frameData(data){
  const m=data.matches.at(-1);
  if(!m)return {i:0,k:0,sv:null,players:[],bans:[[],[]],maps:[],phase:"対戦開始待ち",last:"",wins:[0,0],total:[0,0],map:"",round:{},rows:[]};
  const r=Score.result(m);
  const i=r.next>=0?r.next:r.rows.findLastIndex(x=>x.status==="終了");
  const s=m.sets[i]||Score.emptySet(),k=Number(s.halves[0]>=0);
  const a=m.bp?Draft.read(m,i):null;
  const first=a?(a.first??a.sidePlan):s.first,sv=first==null?null:first^k;
  const d=s.details?.[k],n=a?.next;
  const maps=a?.entries.filter(x=>x.role==="map"&&x.action==="BAN").map(x=>x.value)||[];
  const bans=[d?.banS,d?.banH].map(x=>x?x.split(/[、,，\n]+/).map(y=>y.trim()).filter(Boolean):[]);
  const round=a?Draft.round(m.rules||Draft.base(),i,m.bo):{};
  let phase="試合中",last="";
  if(r.done){phase=m.teams[r.winner]+" 勝利";last=r.reason;}
  else if(r.judge)phase="運営判定待ち";
  else if(n){
   phase=roleName[n.role]+(n.role==="side"?"":" ")+n.action;
   last=m.teams[n.actor]+(n.count>1?"　"+n.num+" / "+n.count:"");
  }else if(!a&&s.halves[0]<0&&!s.map)phase="試合開始待ち";
  return {...r,m,i,k,sv,players:d?.players||[],bans,maps,phase,last,map:s.map,round,n};
 }
 function pick(p,idx,focus){
  const name=p?.char||"";
  return `<div class="cpick ${focus?"hot":""}">
   <div class="cface">${art(name)}<em>${idx===4?"H":pad(idx+1)}</em>${Analysis.badge(p)}</div>
   <b class="${smaller(name,6)}">${line(name||"―",9)}</b>
   ${p?.name?`<small>${line(p.name,8)}</small>`:""}
  </div>`;
 }
 function banRow(names,role,num,focus,rail=false){
  const total=Math.max(names.length,num||0);
  const limit=total>7?9:7;
  const start=Math.max(0,names.length-limit);
  return `<div class="cbans ${role} ${total>7?"dense":""}">
   <strong>${roleName[role]}<br>BAN${total>limit?" "+names.length:""}</strong>
   <div class="cbanlist">${start?"<small>+"+start+"</small>":""}
   ${Array.from({length:Math.min(limit,total)},(_,j)=>{
    const name=names[j+start];
    return `<div class="cban ${name?"taken":focus&&j+start===names.length?"hot":""}">${name?picture(name)+`<span${rail&&total<=5&&Array.from(name).length>7?' class="longBan"':""}>${line(name,rail&&total<=5?10:6)}</span>`:""}</div>`;
   }).join("")||"―"}</div></div>`;
 }
 function graphics(data,f){
  const {m,wins,total,sv,i,k,map,maps,players,bans,n,round,rows,phase,last}=f;
  const teamName=t=>m?.teams[t]||"―";
  const tagName=t=>`<div class="cteam t${t}"><strong class="${smaller(teamName(t),10)}">${line(teamName(t),17)}</strong>
    <span>${total[t]} <small>PT</small></span><b>${wins[t]}</b></div>`;
  const role=(t,label)=>`<div class="crole ${t==null?"":"t"+t}"><b>${label}</b><span>${t==null?"陣営未定":line(teamName(t),8)}</span></div>`;
  const focusing=(r,act)=>n?.role===r&&n.action===act;
  const sc=players.slice(0,4).filter(p=>p.char).length;
  const lastRounds=rows.slice(0,i+1).map((row,index)=>({row,index})).slice(-4);
  return `<div class="ctop">
   <div class="ctour"><small>IDENTITY V　 /　${m?"第 "+data.matches.length+" 対戦":"カスタム戦"}</small><b class="${smaller(data.title,11)}">${line(data.title,17)}</b></div>
   ${tagName(0)}
   <div class="cset"><b>${m?i===m.bo?"延長戦":"SET "+pad(i+1):"対戦待機"}</b><span>${m?"BO"+m.bo+"　"+sides[k]:""}</span></div>
   ${tagName(1)}
   <div class="cmap">${picture(map)}<div><small>MAP PICK</small><b>${line(map||"選択待ち",12)}</b></div></div>
  </div>
  <div class="cleft">
   ${role(sv,"サバイバー")}
   <div class="cfour">${[0,1,2,3].map(j=>pick(players[j],j,focusing("survivor","PICK")&&j===sc)).join("")}</div>
  </div>
  <div class="cright">
   ${role(sv==null?null:1-sv,"ハンター")}
   ${pick(players[4],4,focusing("hunter","PICK"))}
   <div class="cmapb ${maps.length>3?"many":""}"><h3>MAP BAN</h3>
    ${maps.map(name=>`<div>${picture(name)}<span>${esc(name)}</span></div>`).join("")||"<small>―</small>"}
   </div>
   <div class="cpoints"><h3>セット得点</h3>${lastRounds.map(({row,index})=>`<div class="${index===i?"current":""}"><small>${index===m.bo?"延長":"S"+(index+1)}</small><b class="t0">${row.pts[0]}</b>–<b class="t1">${row.pts[1]}</b></div>`).join("")||"―"}</div>
  </div>
  <div class="cbottom">
   ${banRow(bans[0],"survivor",round.survivor,focusing("survivor","BAN"))}
   <div class="cphase">${last?`<small>${line(last,24)}</small>`:""}<strong class="${smaller(phase,15)}">${line(phase,22)}</strong></div>
   ${banRow(bans[1],"hunter",round.hunter,focusing("hunter","BAN"))}
  </div>`;
 }
 // Scene selection is local to the person sharing this window.
 const layouts=["自動","試合","BAN・PICK","編成紹介","試合結果","外枠"];
 let scene=0,latest;
 function live(data,f){
  const {m,wins,total,i,k,map,rows}=f;
  const draws=rows.filter(r=>r.status==="終了"&&r.pts[0]===r.pts[1]).length;
  const corner=t=>`<div class="onScore club${t}"><div class="onFlag"></div>
   <div><b class="${smaller(m?.teams[t],6)}">${line(m?.teams[t]||"―",10)}</b><small>W ${wins[t]}　 D ${draws}</small></div>
   <strong class="${smaller(total[t],3)}">${total[t]}</strong></div>`;
  return corner(0)+corner(1)+`<div class="onTitle">${line(data.title,17)}<small>${m?"MATCH "+pad(data.matches.length)+"　/　BO"+m.bo:"対戦待機"}</small></div>
   <div class="onRound">${m?setName(m,i)+"　"+sides[k]:"対戦開始待ち"}<b>${line(map||"マップ未定",12)}</b></div>`;
 }
 function draftScene(data,f,lineup){
  const {m,sv,k,i,map,maps,bans,players,round,n,phase,last,wins,rows}=f;
  const match=m?setName(m,i)+"　"+sides[k]:"対戦待機";
  const names=t=>m&&t!=null?line(m.teams[t],12):"未定";
  const mainMap=`<div class="onMap">${picture(map)}<b>${line(map||"マップ未定",12)}</b><span>${match}</span></div>`;
  const side=sv??0,hu=1-side;
  function lineupTeam(t){
   const draws=rows.filter(row=>row.status==="終了"&&row.pts[0]===row.pts[1]).length;
   return `<div class="onTeam club${t}"><b>${names(sv==null?null:t)}</b><span>${wins[t]} 勝　${draws} 分</span></div>`;
  }
  function portrait(p,j){
   const name=p?.char,focus=n?.action==="PICK"&&
    (j===4?n.role==="hunter":n.role==="survivor"&&players.slice(0,4).filter(x=>x.char).length===j);
   return `<div class="onPlayer ${focus?"hot":""}">${art(name)}
    <em>${j===4?"HUNTER":"SURVIVOR "+pad(j+1)}</em>
    ${Analysis.badge(p)}<div class="onLabel">${p?.name?`<small>${line(p.name,11)}</small>`:""}${line(name||"選択待ち",12)}</div>
   </div>`;
  }
  const group=`<div class="onFour club${side}">${[0,1,2,3].map(j=>portrait(players[j],j)).join("")}</div>`;
  const hunter=`<div class="onHunter club${hu}">${portrait(players[4],4)}</div>`;
  if(lineup)return `<div class="onLineup">
    <div class="onDuel">${lineupTeam(side)}${mainMap}${lineupTeam(hu)}</div>${group}${hunter}</div>`;
  const lock='<svg width="30" height="34" viewBox="0 0 30 34" fill="none"><rect x="3" y="13" width="24" height="18" rx="2" fill="currentColor"/><path d="M8 15V9a7 7 0 0 1 14 0v6" stroke="currentColor" stroke-width="4"/><path d="M15 20v5" stroke="black" stroke-width="4"/></svg>';
  function prior(role,team){
   let rows=f.localPrior||[];
   if(m?.bp){
    if(sv==null)return "";
    rows=Draft.sources(m.rules||Draft.base(),"global",i,m.bo).map(j=>{
     const s=m.sets[j],half=Number(s?.first!==team)^(role==="hunter"?1:0);
     return {set:j+1,chars:(s?.details?.[half]?.players||[]).map(p=>p?.char)};
    });
   }
   if(!rows.length)return "";
   const hunter=role==="hunter";
   return `<div class="onPrior ${role} ${rows.length>=5?"compact":""}">
    <strong>グローバルBAN</strong>${rows.map(({set,chars})=>{
     const cards=(hunter?[4]:[0,1,2,3]).map(p=>`<span title="${esc(chars[p]||"未登録")}">${picture(chars[p])||esc(chars[p])||lock}</span>`).join("");
     return `<div><small>S${set}</small>${hunter?`<b class="${smaller(chars[4],5)}">${line(chars[4]||"―",9)}</b>`:""}${cards}</div>`;
    }).join("")}</div>`;
  }
  return `<div class="draftRail railLeft club${side}">
   ${prior("survivor",side)}
   ${banRow(bans[1],"hunter",round.hunter,n?.role==="hunter"&&n.action==="BAN",true)}
  </div>
  <div class="draftRail railRight club${hu}">
   ${prior("hunter",hu)}
   ${banRow(bans[0],"survivor",round.survivor,n?.role==="survivor"&&n.action==="BAN",true)}
  </div>
  <div class="onStrip">
   ${group}
   <div class="onDesk">${mainMap}
    ${maps.length?`<div class="onMaps">MAP BAN　${maps.map(esc).join(" / ")}</div>`:""}
    <div class="onFight"><b>${names(sv)}</b> VS <b>${names(sv==null?null:hu)}</b></div>
    <strong>${line(phase,17)}</strong><small>${line(last||data.title,20)}</small></div>
   ${hunter}
  </div>`;
 }
 function results(data,f){
  const {m,total,wins,rows,done,winner}=f;
  const team=t=>`<div class="onResultTeam club${t}"><strong>${done?(winner===t?"WIN":"LOSE"):""}</strong>
    <b class="${smaller(m?.teams[t],7)}">${line(m?.teams[t]||"―",16)}</b>
    <span>${wins[t]} セット獲得</span><strong class="${smaller(total[t],3)}">${total[t]}</strong><small>合計ポイント</small></div>`;
  const played=rows.filter(row=>row.status==="終了"||row.status==="進行中");
  return `<div class="onResults"><div class="onHeading">${done?"試合結果":"途中経過"} <small>${line(data.title,26)}　 /　 MATCH ${pad(data.matches.length)}</small></div>
   ${team(0)}<div class="onList ${played.length>4?"long":""}">
    ${played.map(({halves,pts},j)=>`<div class="onRow">${picture(m.sets[j].map)}
     <b class="${smaller(pts[0],3)}">${pts[0]}</b><div><strong>${setName(m,j)}　${line(m.sets[j].map||"―",11)}</strong>
     ${halves.map((pt,h)=>`<span>${pt?.[0]??"―"}　 <small>${sides[h]}</small> 　${pt?.[1]??"―"}</span>`).join("")}</div><b class="${smaller(pts[1],3)}">${pts[1]}</b></div>`).join("")||"集計待ち"}
   </div>${team(1)}</div>`;
 }
 function draw(){
  const base=frameData(latest);
  const f=overlay?base:Analysis.decorate(base,[latest.matches.length,base.i,base.k,base.m?.date].join("/"));
  const choice=overlay?5:scene||(f.done||f.judge?4:f.scene||(f.n?2:1));
  const changed=stage.dataset.scene!==String(choice);
  if(changed){
   board.getAnimations().forEach(a=>a.cancel());
   stage.dataset.scene=choice;
  }
  const html=choice===5?graphics(latest,f):choice===4?results(latest,f):
    choice===1?live(latest,f):draftScene(latest,f,choice===3);
  if(html!==board.last){board.innerHTML=html;board.last=html;}
  if(changed&&choice===2&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
   board.animate([{opacity:0},{opacity:1}],{duration:180,delay:220,fill:"backwards"});
  }
  if(!overlay)$("#castScene").value=scene;
 }
 function fit(){
  const host=stage.parentElement;
  stage.style.transform="translate(-50%,-50%) scale("+Math.min(host.clientWidth/1920,host.clientHeight/1080)+")";
 }
 function stop(){
  const old=stream;stream=null;
  old?.getTracks().forEach(t=>t.stop());
  if(!video)return;
  video.srcObject=null;video.muted=true;
  stage.classList.remove("playing");
  $("#castStop").disabled=$("#castAudio").disabled=true;
  $("#castAudio").textContent="音声なし";
  $("#castStart").textContent="画面を選ぶ";
 }
 function report(msg){$("#castInfo").textContent=msg;}
 async function select(){
  if(!navigator.mediaDevices?.getDisplayMedia)return report("画面の取得にはPC版のChromeまたはEdgeでHTTPSのリンクを開いてください。");
  let incoming;
  $("#castStart").disabled=$("#castCenter").disabled=true;
  try{
   incoming=await navigator.mediaDevices.getDisplayMedia({
    video:{displaySurface:"window",frameRate:{ideal:60}},audio:true,
    selfBrowserSurface:"exclude",monitorTypeSurfaces:"exclude",systemAudio:"exclude"
   });
   const track=incoming.getVideoTracks()[0];
   if(!track||track.readyState==="ended"||!stage.isConnected){incoming.getTracks().forEach(t=>t.stop());return;}
   stop();
   stream=incoming;
   track.addEventListener("ended",()=>{if(stream===incoming){stop();report("映像の共有が終了しました。");}});
   video.srcObject=incoming;
   await video.play();
   if(stream!==incoming)return;
   stage.classList.add("playing");
   $("#castStop").disabled=false;
   $("#castStart").textContent="映像を変更";
   const audio=incoming.getAudioTracks()[0];
   if(audio){
    $("#castAudio").disabled=false;$("#castAudio").textContent="音声をオン";
    audio.addEventListener("ended",()=>{if(stream===incoming){video.muted=true;$("#castAudio").disabled=true;$("#castAudio").textContent="音声なし";}});
   }
   report("全画面にしてDiscordでこのウィンドウを共有してください。Escで操作に戻れます。");
  }catch(e){
   if(incoming&&stream===incoming)stop();
   report(e.name==="NotAllowedError"?"選択をキャンセルしたか、画面共有が許可されていません。":"映像を取得できません。ゲームをウィンドウ表示にして選び直してください。");
  }finally{$("#castStart").disabled=$("#castCenter").disabled=false;}
 }
 async function full(){
  try{if(document.fullscreenElement)await document.exitFullscreen();else await $("#castHost").requestFullscreen();}
  catch{report("全画面にできませんでした。ブラウザの全画面設定を確認してください。");}
 }
 function mount(){
  const host=document.createElement("div");
  host.id="production";
  host.innerHTML=`${overlay?"":`<div class="castTools">
   <b>配信画面</b><select id="castScene" aria-label="配信レイアウト" title="全画面でも数字キー 1〜6 で切り替え">${layouts.map((name,j)=>`<option value="${j}">${j+1}　${name}</option>`).join("")}</select><button id="castStart" class="gold">画面を選ぶ</button><button id="castStop" class="outline" disabled>映像を停止</button>
   <button id="castAudio" class="outline" disabled>音声なし</button>
   <button id="scanOpen" class="outline">映像解析</button>
   <button id="statsOpen" class="outline">試合後分析</button>
   <button id="castFull" class="outline">全画面</button><span id="castInfo" role="status">第五人格の観戦ウィンドウを選択 → 全画面 → Discordでこのウィンドウを共有</span>
   <button id="castOBS" class="text">OBS用URLをコピー</button></div>`}
   <div id="castHost"><div id="castStage">
    ${overlay?"":`<div id="castScreen"><video muted autoplay playsinline></video><div class="castIdle">
     <p>大会の進行は自動で反映されます</p><button class="gold" id="castCenter">第五人格の画面を選ぶ</button>
     <small>映像はこのPC内で合成します</small></div></div>`}
    <div id="castBoard"></div><div id="castSignal" hidden>再接続中</div>
   </div></div>`;
  document.body.append(host);
  stage=$("#castStage");board=$("#castBoard");
  observer=new ResizeObserver(fit);observer.observe($("#castHost"));fit();
  if(overlay)return;
  $("#castScene").onchange=e=>{scene=Number(e.target.value);draw();e.target.blur();};
  document.addEventListener("keydown",e=>{
   if(document.querySelector("dialog[open]")||e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.tagName==="SELECT"||!stage.isConnected)return;
   if(/^[1-6]$/.test(e.key)){scene=Number(e.key)-1;draw();}
   if(e.key.toLowerCase()==="f")full();
  });
  video=$("#castScreen video");
  Analysis.mount(video,draw);
  $("#castStart").onclick=$("#castCenter").onclick=select;
  $("#castFull").onclick=full;
  video.ondblclick=full;
  $("#castStop").onclick=()=>{stop();report("映像を停止しました。");};
  $("#castAudio").onclick=e=>{video.muted=!video.muted;e.currentTarget.textContent=video.muted?"音声をオン":"音声をオフ";report("音が二重になる場合は音声をオフにしてください。");};
  $("#castOBS").onclick=async()=>{
   const url=Room.castLink("overlay");
   try{await navigator.clipboard.writeText(url);report("OBS用URLをコピーしました。1920×1080、映像は左144・上81、1632×918です。");}
   catch{window.prompt("OBSのブラウザソースに設定するURL",url);}
  };
  window.addEventListener("pagehide",stop);
 }
 function waiting(){
  if(!overlay)$("#content").textContent="大会に接続中です…";
 }
 function invalid(){
  stop();observer?.disconnect();$("#production")?.remove();
  $("#content").textContent="配信リンクが無効です。観戦画面の「配信」から開き直してください。";
 }
 function render(data){
  if(!stage)mount();
  document.title=data.title+" ｜ 配信画面";
  $("#content").textContent="";
  $("#castSignal").hidden=Room.online;
  if(!overlay)stage.style.setProperty("--poster","url("+artUrl(data.art)+")");
  latest=data;draw();
 }
 return {active,render,invalid,waiting};
})();
