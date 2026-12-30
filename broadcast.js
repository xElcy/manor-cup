"use strict";
const Broadcast=(()=>{
 const mode=document.documentElement.dataset.cast;
 const active=!!mode,overlay=mode==="overlay";
 let stream,stage,video,board,observer,effects,mix;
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
  const s=m.sets[i]||Score.emptySet(Draft.planned(m.rules,i,m.bo)),k=m.fixed?0:Number(s.halves[0]>=0);
  const a=m.bp?Draft.read(m,i):null;
  const first=a?(a.first??a.sidePlan):s.first,sv=first==null?null:first^k;
  const d=s.details?.[k],n=a?.next;
  const maps=a?.entries.filter(x=>x.role==="map"&&x.action==="BAN").map(x=>x.value)||[];
  const bans=[d?.banS,d?.banH].map(x=>x?x.split(/[、,，\n]+/).map(y=>y.trim()).filter(Boolean):[]);
  const round=a?Draft.round(m.rules||Draft.base(),i,m.bo):{};
  let phase="試合中",last="";
  if(r.done){phase=r.winner<0?"引き分け":m.teams[r.winner]+" 勝利";last=r.reason;}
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
    if(name===Draft.blankBan)return '<div class="cban passedBan" aria-label="空白">―</div>';
    return `<div class="cban ${name?"taken":focus&&j+start===names.length?"hot":""}">${name?picture(name)+`<span${rail&&total<=5&&Array.from(name).length>7?' class="longBan"':""}>${line(name,rail&&total<=5?10:6)}</span>`:""}</div>`;
   }).join("")||"―"}</div></div>`;
 }
 function graphics(data,f){
  const {m,wins,total,sv,i,k,map,maps,players,bans,n,round,rows,phase,last}=f;
  const teamName=t=>m?.teams[t]||"―";
  const tagName=t=>`<div class="cteam t${t}"><strong class="${smaller(teamName(t),10)}">${line(teamName(t),17)}</strong>
    <span>${total[t]} <small>PT</small></span><b>${Score.cumulative(m)?"":wins[t]}</b></div>`;
  const role=(t,label)=>`<div class="crole ${t==null?"":"t"+t}"><b>${label}</b><span>${t==null?"陣営未定":line(teamName(t),8)}</span></div>`;
  const focusing=(r,act)=>n?.role===r&&n.action===act;
  const sc=players.slice(0,4).filter(p=>p.char).length;
  const lastRounds=rows.slice(0,i+1).map((row,index)=>({row,index})).slice(-4);
  return `<div class="ctop">
   <div class="ctour"><small>IDENTITY V　 /　${m?"第 "+data.matches.length+" 対戦":"カスタム戦"}</small><b class="${smaller(data.title,11)}">${line(data.title,17)}</b></div>
   ${tagName(0)}
   <div class="cset"><b>${m?setName(m,i):"対戦待機"}</b><span>${m?.fixed?"全"+m.bo+"試合":m?(m.pointsOnly?"全"+m.bo+"セット":"BO"+m.bo)+"　"+sides[k]:""}</span></div>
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
    ${maps.map(name=>name===Draft.blankBan?'<div class="passedBan" aria-label="空白">―</div>':`<div>${picture(name)}<span>${esc(name)}</span></div>`).join("")||"<small>―</small>"}
   </div>
   <div class="cpoints"><h3>${m?.fixed?"試合得点":"セット得点"}</h3>${lastRounds.map(({row,index})=>`<div class="${index===i?"current":""}"><small>${index===m.bo?"延長":"S"+(index+1)}</small><b class="t0">${row.pts[0]}</b>–<b class="t1">${row.pts[1]}</b></div>`).join("")||"―"}</div>
  </div>
  <div class="cbottom">
   ${banRow(bans[0],"survivor",round.survivor,focusing("survivor","BAN"))}
   <div class="cphase">${last?`<small>${line(last,24)}</small>`:""}<strong class="${smaller(phase,15)}">${line(phase,22)}</strong></div>
   ${banRow(bans[1],"hunter",round.hunter,focusing("hunter","BAN"))}
  </div>`;
 }
 // Scene selection is local to the person sharing this window.
 const layouts=["自動","試合","BAN・PICK","編成紹介","試合結果","外枠","待機・次戦予告","マップ選択","映像付きBAN・PICK"];
 let scene=0,latest,scoreKey,showResult=false,resultTimer,postGame=false;
 function memberList(data,team){
  const roster=Lineup.names(data,team);
  if(!roster.length)return "";
  return `<div class="castMembers">${roster.slice(0,10).map(n=>`<span>${line(n,12)}</span>`).join("")}${roster.length>10?"ほか"+(roster.length-10)+"人":""}</div>`;
 }
 function mapBoard(data,f){
  const {m,i,wins,total}=f;
  if(!m?.bp)return waitingCard(data,f);
  const a=Draft.read(m,i),n=a.next,rules=m.rules||Draft.base();
  const excluded=new Set(Draft.sources(rules,"maps",i,m.bo).map(j=>m.sets[j]?.map));
  const bans=a.entries.filter(x=>x.action==="BAN"&&x.role==="map").map(x=>x.value);
  const side=t=>`<div class="mapTeam club${t}">
    <small>${a.preset?(m.fixed?(t?"ハンター":"サバイバー"):a.mapTeam===t?"先攻":"後攻　陣営選択"):a.mapTeam===t?"先攻　MAP PICK":m.fixed?"後攻":"後攻　陣営選択"}</small>
    <b>${line(m.teams[t],14)}</b><span>${Score.cumulative(m)?"":wins[t]+" 勝　"}${total[t]} PT</span></div>`;
  const turn=n?.role==="map"?"マップ "+n.action+(n.count>1?"　"+n.num+" / "+n.count:""):n?.role==="side"?"前半の陣営選択":"マップ決定　／　対戦待ち";
  const who=n?.role==="map"||n?.role==="side"?n.actor:a.mapTeam;
  const card=({name})=>{
   const picked=name===a.map,ban=bans.indexOf(name);
   const status=picked?"PICK":ban>=0?"BAN "+pad(ban+1):rules.blocked.map.includes(name)?"事前BAN":excluded.has(name)?"使用済み":"";
   return `<div class="mapCard ${picked?"chosen":status?"out":""}">${picture(name)}<b>${esc(name)}</b>${status?`<span>${status}</span>`:""}</div>`;
  };
  return `<div class="mapShow">
    <section>${side(0)}<div class="mapTurn club${who}"><small>${line(data.title,18)}　／　${setName(m,i)}</small>
    <strong>${turn}</strong><b>${line(a.map||m.teams[who],18)}</b></div>${side(1)}</section>
    <div class="mapGrid">${Catalog.map.map(card).join("")}</div>
    <div class="mapHistory"><b>BAN</b> ${bans.map(esc).join(" ・ ")||"―"}　　<b>PICK</b> ${esc(a.map||"―")}
    ${m.fixed?`　　${line(m.teams[0],9)} 鯖 ／ ${line(m.teams[1],9)} ハンター`:a.first!=null?`　　前半　${line(m.teams[a.first],9)} 鯖先 ／ ${line(m.teams[1-a.first],9)} ハンター先`:""}</div>
    <div class="mapRosters">${m.teams.map((name,t)=>`<div class="club${t}">${memberList(data,name)}</div>`).join("")}</div>
  </div>`;
 }
 function waitingCard(data,f){
  const upcoming=f.done||!f.m?data.upNext:f.m.teams;
  const subtitle=f.returning&&f.awaitingScore?"次の対戦待ち":f.awaitingScore?"結果を集計中":f.judge?"判定待ち":f.done||!f.m?"次の対戦":stageName(f.m,f.i,f.k);
  const team=t=>`<div class="club${t}"><strong style="font-size:${Math.min(78,Math.floor(1240/Math.max(1,Array.from(upcoming[t]).length)))}px">${esc(upcoming[t])}</strong>${memberList(data,upcoming[t])}</div>`;
  return `<div class="castWaiting"><small>${line(data.title,32)}</small>
   <h2>${subtitle}</h2>
   ${f.m?`<div class="waitingPoints">${f.done?"前の対戦　":""}${line(f.m.teams[0],14)}　<b>${f.total[0]} : ${f.total[1]}</b>　${line(f.m.teams[1],14)}　／　${Score.cumulative(f.m)?Score.goalLabel(f.m):"セット "+f.wins[0]+" - "+f.wins[1]}</div>`:""}
   ${upcoming&&!f.judge&&!f.awaitingScore?`<section>${team(0)}<i>VS</i>${team(1)}</section>`:""}
   <p>${!f.done&&f.map&&!f.awaitingScore?esc(f.map)+"　／　":""}${f.done&&!upcoming?"次の対戦をお待ちください":f.awaitingScore?"結果を集計しています":f.judge?"しばらくお待ちください":"まもなく開始"}</p></div>`;
 }
 function autoScene(data,f){
  const count=f.rows.reduce((n,r)=>n+r.halves.filter(Boolean).length,0);
  const key=[data.matches.length,count,f.done,f.judge].join("/");
  if(f.returning){
   // The administrator may submit or correct the score during the card.
   // Consume those updates without restarting the ten-second window.
   scoreKey=key;
   if(!postGame){
    postGame=showResult=true;
    clearTimeout(resultTimer);
    resultTimer=setTimeout(()=>{showResult=false;if(stage.isConnected)draw();},10000);
   }
   return showResult?4:6;
  }
  if(postGame){postGame=showResult=false;clearTimeout(resultTimer);}
  if(key!==scoreKey){
   clearTimeout(resultTimer);
   showResult=count>0&&(f.done||f.judge||scoreKey!=null&&+scoreKey.split("/")[0]===data.matches.length&&+scoreKey.split("/")[1]<count);
   scoreKey=key;
   if(showResult)resultTimer=setTimeout(()=>{showResult=false;if(stage.isConnected)draw();},8500);
  }
  const a=f.m?.bp?Draft.read(f.m,f.i):null;
  const started=a?a.entries.some(x=>x.k===f.k):!!f.map&&!f.k;
  if(!f.done&&!f.judge&&(f.scene||started||!f.k&&a?.entries.length))showResult=false;
  if(showResult)return 4;
  if(f.done||f.judge||!f.m&&!f.scene&&data.upNext)return 6;
  // A map and side alone do not mean the game has left the lobby.
  if(!f.scene&&a?.preset&&a.first!=null&&f.n)return 2;
  if(f.lobby)return a&&!f.k?8:6;
  if(!f.scene&&a&&!f.k&&!started)return 8;
  return f.scene||(f.m&&!started?6:f.n?2:1);
 }
 function live(data,f){
  const {m,wins,total,i,k,map,rows}=f;
  const draws=rows.filter(r=>r.status==="終了"&&r.pts[0]===r.pts[1]).length;
  const corner=t=>`<div class="onScore club${t}"><div class="onFlag"></div>
   <div><b class="${smaller(m?.teams[t],6)}">${line(m?.teams[t]||"―",10)}</b><small>${m?.fixed?(m.goalTeam===t?"目標 "+Number(m.goal)+" PT":t?"HUNTER":"SURVIVORS"):m?.pointsOnly?"合計ポイント":`W ${wins[t]}　 D ${draws}`}</small></div>
   <strong class="${smaller(total[t],3)}">${total[t]}</strong></div>`;
  return corner(0)+corner(1)+`<div class="onTitle">${line(data.title,17)}<small>${m?"MATCH "+pad(data.matches.length)+"　/　"+Score.format(m):"対戦待機"}</small></div>
   <div class="onRound">${m?stageName(m,i,k):"対戦開始待ち"}<b>${line(map||"マップ未定",12)}</b></div>
   ${f.players.some(p=>p.name)?`<div class="liveNames">${f.players.map((p,j)=>`<div class="club${(f.sv??0)^Number(j===4)}">${picture(p.char)}<div><b>${line(p.name||"―",10)}</b><small>${line(p.char||(j===4?"ハンター":"サバイバー"),10)}</small></div></div>`).join("")}</div>`:""}`;
 }
 // Header ornaments use strokes so they scale cleanly with the 1920px stage.
 const mapStyles={
  "レオの思い出":["snow","M24 3v42M6 13l36 22M6 35l36-22M18 7l6 6 6-6M18 41l6-6 6 6M7 20l8-1-2-8M41 28l-8 1 2 8M7 28l8 1-2 8M41 20l-8-1 2-8M24 16l7 4v8l-7 4-7-4v-8z"],
  "軍需工場":["iron","M5 39V21l11-7v9l11-8v9l7-4 1-12h5l2 31zM11 30h3m7 0h3m7 0h3"],
  "赤の教会":["rose","M24 3Q2 23 24 45Q46 23 24 3zM3 24Q24 2 45 24Q24 46 3 24zM24 9v30M9 24h30"],
  "聖心病院":["pulse","M2 25h10l5-10 7 22 7-29 4 17h11M5 10h7M8.5 6.5v7"],
  "湖景村":["tide","M4 28q5-5 10 0t10 0t10 0t10 0M4 36q5-5 10 0t10 0t10 0t10 0M12 22a12 12 0 0 1 24 0M24 3v4M6 11l3 3m30 0 3-3"],
  "月の河公園":["wheel","M24 4a17 17 0 1 0 .01 0M24 4v17L7 21h34M12 9l24 24m0-24L12 33M14 44l10-23 10 23M11 44h26"],
  "永眠町":["moon","M36 35A18 18 0 0 1 20 5a18 18 0 1 0 16 30zM34 6v15m-7-7h14M19 26h7m-3-4v8"],
  "中華街":["silk","M24 2v5M15 7h18v4H15zM15 11c-13 4-13 20 0 23h18c13-3 13-19 0-23M19 11q-11 12 0 23m10-23q11 12 0 23M16 38h16m-8 0v8"],
  "罪の森":["pine","M24 3L13 19h6L8 33h32L29 19h6zM24 13v31M16 26l8 6 8-6"]
 };
 function mapTitle(map,match){
  const [theme,path]=mapStyles[map]||[];
  const icon=path?`<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${path}"/></svg>`:"";
  return `<div class="bpMap" data-theme="${theme||"plain"}"><small>${match}</small>
   <div class="bpName">${icon}<b>${line(map||"マップ未定",12)}</b>${icon}</div></div>`;
 }
 function draftScene(data,f,lineup){
  const {m,sv,k,i,map,maps,bans,players,round,n,phase,last,wins,rows}=f;
  const match=m?stageName(m,i,k):"対戦待機";
  const names=t=>m&&t!=null?line(m.teams[t],12):"未定";
  const mainMap=`<div class="onMap">${picture(map)}<b>${line(map||"マップ未定",12)}</b><span>${match}</span></div>`;
  const side=sv??0,hu=1-side;
  function lineupTeam(t){
   const draws=rows.filter(row=>row.status==="終了"&&row.pts[0]===row.pts[1]).length;
   return `<div class="onTeam club${t}"><b>${names(sv==null?null:t)}</b><span>${Score.cumulative(m)?"":wins[t]+" 勝　"+draws+" 分　"}${f.total[t]} PT</span></div>`;
  }
  function portrait(p,j){
   const name=p?.char,focus=n?.action==="PICK"&&
    (j===4?n.role==="hunter":n.role==="survivor"&&players.slice(0,4).filter(x=>x.char).length===j);
   return `<div class="onPlayer ${focus?"hot":""}"><span class="portraitTrim" aria-hidden="true"></span>${art(name)}
    <em>${j===4?"HUNTER":"SURVIVOR "+pad(j+1)}</em>
    ${Analysis.badge(p,j,lineup)}<div class="onLabel">${p?.name?`<small>${line(p.name,11)}</small>`:""}<span>${line(name||(lineup?"未判定":"選択待ち"),12)}</span></div>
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
    rows=Draft.sources(m.rules||Draft.base(),Draft.globalKey(role),i,m.bo).map(j=>{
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
  if(scene!==8){
   const team=(t,role)=>`<div class="bpTeam club${t}">
    <div><small>${role}</small><b class="${smaller(m?.teams[t],10)}">${names(sv==null?null:t)}</b></div>
    <span>${m?.fixed&&m.goalTeam===t?"目標 "+Number(m.goal):Score.cumulative(m)?"累計":wins[t]+" 勝"}</span><strong>${f.total[t]}</strong><small>PT</small></div>`;
   const actor=n?.actor===side?"survivor":n?.actor===hu?"hunter":"";
   const slots=(team,role,count,values)=>`<div class="bpBans club${team}">${banRow(values,role,count,n?.role===role&&n.action==="BAN",true)}</div>`;
   return `<div class="bpStage" data-turn="${actor}">
    <div class="bpWorld">${picture(map)}</div>
    <div class="bpLight club${side}"></div><div class="bpLight right club${hu}"></div>
    <div class="bpHeader">${team(side,"SURVIVOR")}
     ${mapTitle(map,match)}
     ${team(hu,"HUNTER")}</div>
    <div class="bpHistory club${side}">${prior("survivor",side)}</div>
    <div class="bpHistory right club${hu}">${prior("hunter",hu)}</div>
    <div class="onStrip">${group}${hunter}</div>
    <div class="bpFooter">
     ${slots(side,"hunter",round.hunter,bans[1])}
     <div class="onDesk"><strong>${line(phase,17)}</strong><small>${line(last||data.title,21)}</small>${CastClock.html}</div>
     ${slots(hu,"survivor",round.survivor,bans[0])}
    </div>
    <div class="bpEvent"><span>${line(data.title,25)}</span>${maps.length?`<span>MAP BAN　${line(maps.join(" / "),48)}</span>`:""}</div>
   </div>`;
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
    <div class="onFight"><b>${names(sv)}</b> ${sv==null?"VS":f.total[side]+" : "+f.total[hu]} <b>${names(sv==null?null:hu)}</b></div>
    <strong>${line(phase,17)}</strong><small>${line(last||data.title,20)}</small>${CastClock.html}</div>
   ${hunter}
  </div>`;
 }
 function results(data,f){
  const {m,total,wins,rows,done,winner}=f;
  const rate=m?.rules?.scoring==="chairs"?m.rules.chairValue:null;
  const team=t=>`<div class="onResultTeam club${t}"><strong>${done?(winner<0?"DRAW":winner===t?"WIN":"LOSE"):""}</strong>
    <b class="${smaller(m?.teams[t],7)}">${line(m?.teams[t]||"―",16)}</b>
    <span>${m?.fixed?(t?"HUNTER":"SURVIVORS"):m?.pointsOnly?"合計点戦":wins[t]+" セット獲得"}</span><strong class="${smaller(total[t],3)}">${total[t]}</strong><small>${rate?`吊り ${total[t]/rate} 回 × ${Number(rate)} 点`:"合計ポイント"}</small></div>`;
  const played=rows.filter(row=>row.status==="終了"||row.status==="進行中");
  return `<div class="onResults"><div class="onHeading">${done?"試合結果":f.awaitingScore?"試合成績　集計中":f.returning?"試合成績":"途中経過"} <small>${line(data.title,26)}　 /　 MATCH ${pad(data.matches.length)}${Score.cumulative(m)?"　／　"+Score.goalLabel(m):""}</small></div>
   ${team(0)}<div class="onList ${played.length>4?"long":""}">
    ${played.map(({halves,pts},j)=>`<div class="onRow">${picture(m.sets[j].map)}
     <b class="${smaller(pts[0],3)}">${pts[0]}</b><div><strong>${setName(m,j)}　${line(m.sets[j].map||"―",11)}</strong>
     ${halves.map((pt,h)=>`<span>${pt?.[0]??"―"}　 <small>${m.fixed?"獲得点":sides[h]}</small> 　${pt?.[1]??"―"}</span>`).join("")}</div><b class="${smaller(pts[1],3)}">${pts[1]}</b></div>`).join("")||"集計待ち"}
   </div>${team(1)}</div>`;
 }
 function draw(){
  const base=frameData(latest);
  const f=overlay?base:Analysis.decorate(base,[latest.matches.length,base.i,base.k,base.m?.date].join("/"));
  const automatic=overlay?5:autoScene(latest,f);
  const choice=scene===8?2:scene===7?8:scene||automatic;
  const outgoing=!scene&&choice===1&&stage.dataset.scene==="3"?board.querySelector(".onLineup"):null;
  const changed=stage.dataset.scene!==String(choice);
  if(changed){
   board.getAnimations().forEach(a=>a.cancel());
   stage.dataset.scene=choice;
  }
  const html=choice===8?mapBoard(latest,f):choice===7?"":choice===6?waitingCard(latest,f):choice===5?graphics(latest,f):choice===4?results(latest,f):
    choice===1?live(latest,f):draftScene(latest,f,choice===3);
  mix?.scene(choice);
  if(choice===7&&f.spawn){
   Spawn.paint(board,f,art,line,mix);
   board.last=null;
  }else if(html!==board.last){board.innerHTML=html;board.last=html;}
  effects.update(latest,base,f,choice,!scene,outgoing);
  if(!overlay)CastClock.paint();
  if(!overlay)$("#castScene").value=scene;
 }
 function fit(){
  const host=stage.parentElement;
  stage.style.transform="translate(-50%,-50%) scale("+Math.min(host.clientWidth/1920,host.clientHeight/1080)+")";
 }
 // Keep the video muted and play exactly one audio track, even if the source
 // is reselected independently. Never route the level meter to the speakers.
 const captureOptions={
  video:{displaySurface:"window",frameRate:{ideal:60}},
  audio:{suppressLocalAudioPlayback:true,echoCancellation:false,noiseSuppression:false,autoGainControl:false},
  windowAudio:"window",selfBrowserSurface:"exclude",monitorTypeSurfaces:"exclude",systemAudio:"exclude"
 };
 let sound,levelTimer,meterContext;
 function clearSound(){
  mix?.stop(true);
  clearInterval(levelTimer);
  meterContext?.close().catch(()=>{});meterContext=null;
  if(sound){
   sound.pause();sound.srcObject.getTracks().forEach(t=>t.stop());sound.srcObject=null;sound=null;
  }
  if(!video)return;
  $("#castLevel").hidden=true;$("#castLevel").value=0;
  $("#castAudio").textContent="音声を選ぶ";
  $("#changeAudio").hidden=true;
 }
 async function playSound(){
  const player=sound;
  try{
   await player.play();
   if(player!==sound)return;
   $("#castAudio").textContent="音声をオフ";
   meterContext?.resume().catch(()=>{});
   report("音声オン　メーターが動くことを確認し、Discordでこのウィンドウを共有してください。");
  }catch{
   if(player!==sound)return;
   $("#castAudio").textContent="音声をオン";
   report("音声の自動再生が止まりました。「音声をオン」を押してください。");
  }
 }
 function attachSound(track){
  clearSound();
  const player=sound=new Audio();
  player.srcObject=new MediaStream([track]);
  $("#changeAudio").hidden=false;
  track.addEventListener("ended",()=>{
   if(sound!==player)return;
   clearSound();report("音声の共有が終了しました。「音声を選ぶ」で再接続できます。");
  });
  try{
   meterContext=new AudioContext();
   const analyser=meterContext.createAnalyser(),source=meterContext.createMediaStreamSource(player.srcObject);
   analyser.fftSize=1024;source.connect(analyser);
   const buf=new Float32Array(analyser.fftSize),meter=$("#castLevel");
   meter.hidden=false;
   levelTimer=setInterval(()=>{
    analyser.getFloatTimeDomainData(buf);
    let power=0;for(const sample of buf)power+=sample*sample;
    meter.value=player.paused?0:Math.max(0,1+Math.log10(power/buf.length+1e-10)/6);
   },100);
  }catch{ /* Playback also works in browsers without a level meter. */ }
  mix?.attach();
  playSound();
 }
 async function selectSound(){
  const current=stream;
  if(!current)return;
  report("ゲームのウィンドウかタブを選び、音声の共有をオンにしてください。映像は変わりません。");
  try{
   const selected=await navigator.mediaDevices.getDisplayMedia(captureOptions);
   const audio=selected.getAudioTracks().find(t=>t.readyState==="live");
   selected.getTracks().forEach(t=>{if(t!==audio||current!==stream)t.stop();});
   if(current!==stream)return;
   if(!audio)return report("音声を取得できません。共有ダイアログでゲームの音声共有が選べるか確認してください。");
   attachSound(audio);
  }catch{report("音声の選択を中止しました。映像はそのまま続きます。");}
 }
 function stop(){
  CastClock.reset();
  clearSound();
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
   incoming=await navigator.mediaDevices.getDisplayMedia(captureOptions);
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
   $("#castAudio").disabled=false;
   const audio=incoming.getAudioTracks().find(t=>t.readyState==="live");
   if(audio)attachSound(audio);
   else{
    $("#castAudio").textContent="音声を選ぶ";
    report("映像のみです。「音声を選ぶ」でゲームを選び、音声の共有をオンにしてください。");
   }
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
   <b>配信画面</b><select id="castScene" aria-label="配信レイアウト" title="全画面でも数字キー 1〜9 で切り替え">${layouts.map((name,j)=>`<option value="${j}">${j+1}　${name}</option>`).join("")}</select><button id="castStart" class="gold">画面を選ぶ</button><button id="castStop" class="outline" disabled>映像を停止</button>
   <button id="castAudio" class="outline" disabled>音声なし</button>
   <meter id="castLevel" min="0" max="1" value="0" style="width:58px" aria-label="ゲーム音量" title="ゲーム音量" hidden></meter>
   <button id="changeAudio" class="text" hidden>音源変更</button>
   <button id="scanOpen" class="outline">${admin?"映像解析・同期":"映像解析"}</button>
   <button id="statsOpen" class="outline">試合後分析</button>
   <button id="castMotion" class="outline" title="演出の切り替え（E）">演出 ON</button>
   <details id="fxMix"><summary>効果音</summary><div>
    <label><input type="checkbox"> 演出に効果音を付ける</label>
    <label>音量 <input aria-label="効果音の音量" type="range" min="0" max="100"><output></output></label>
    <label><input type="checkbox"> 効果音の間は共有音声を少し下げる</label>
    <label>秒針の音 <select id="castTicks"><option value="10">残り10秒</option><option value="60">常時</option><option value="0">なし</option></select></label>
    <label><input type="checkbox" id="castMusic"> 場面ごとのBGM</label>
    <label>曲セット <select id="castBank"><option value="standard">標準</option><option value="horror" disabled>ホラー</option></select></label>
    <a href="./music.html" target="_blank" rel="noopener" style="color:#f9d99f">ホラーBGMの設定・試聴 ↗</a>
    <label>BGM <input aria-label="BGMの音量" type="range" min="0" max="100"><output></output></label>
    <small id="castMixNote" role="status">試合開始でBGMから共有音声に戻ります。</small>
   </div></details>
   <button id="castPreview" class="text" title="配信にも映ります。BAN → サバイバーPICK → ハンターPICK → 試合開始 の順に確認">演出確認</button>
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
  if(!overlay)mix=CastAudio.mount(()=>sound);
  effects=CastEffects.mount(stage,board,art,line,f=>draftScene(latest,f,true),mix);
  if(overlay)return;
  CastClock.mount(stage,mix?.tick);
  $("#castScene").onchange=e=>{scene=Number(e.target.value);draw();e.target.blur();};
  document.addEventListener("keydown",e=>{
   if(document.querySelector("dialog[open]")||e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.tagName==="SELECT"||!stage.isConnected)return;
   if(/^[1-9]$/.test(e.key)){scene=Number(e.key)-1;draw();}
   if(e.key.toLowerCase()==="f")full();
   if(e.key.toLowerCase()==="e")$("#castMotion").click();
  });
  video=$("#castScreen video");
  Analysis.mount(video,draw);
  $("#castStart").onclick=$("#castCenter").onclick=select;
  $("#castFull").onclick=full;
  video.ondblclick=full;
  $("#castStop").onclick=()=>{stop();report("映像を停止しました。");};
  $("#changeAudio").onclick=selectSound;
  $("#castAudio").onclick=e=>{
   if(!sound)return selectSound();
   if(sound.paused)return playSound();
   sound.pause();e.currentTarget.textContent="音声をオン";report("共有音声はオフです。演出の音は「効果音」で変更できます。");
  };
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
  stop();effects?.destroy();mix?.destroy();observer?.disconnect();$("#production")?.remove();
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
