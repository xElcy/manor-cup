"use strict";
const wikiBase="https://wiki.biligame.com/dwrg/";
const imageFor=name=>Object.values(Catalog).flat().find(c=>c.name===name);
function picture(name,cls=""){
 const c=imageFor(name);
 return c?`<img class="${cls}" alt="" referrerpolicy="no-referrer" src="${esc(c.src)}">`:"";
}
document.addEventListener("error",e=>{
 if(e.target.tagName==="IMG" && e.target.src.includes("patchwiki.biligame.com"))e.target.hidden=true;
},true);
function pastDraft(m,i){
 const a=Draft.read(m,i);
 if(!a.entries.length)return "";
 return `<div class="bpLog">${a.entries.map(x=>`<span>${x.k===-1?"マップ":m.fixed?"キャラ":sides[x.k]}　${tag(x.actor,team(m,x.actor))}　${x.action}　${x.role==="side"?"前半 "+team(m,x.value)+" がサバイバー":picture(x.value)+esc(x.value)}</span>`).join("")}</div>`;
}
function reuseNote(cfg,i,bo){
 if(!i)return "";
 const notes=[];
 for(const [key,label] of [["maps","マップ再使用禁止"],["global","サバイバーのグローバルBAN"],["hunterGlobal","ハンターのグローバルBAN"]]){
  if((cfg[key]??cfg.global)!=="custom")continue;
  const sources=Draft.sources(cfg,key,i,bo);
  notes.push(label+"　"+(sources.length?"第"+sources.map(j=>j+1).join("・")+"セットの使用分":"なし"));
 }
 return notes.length?`<small class="reuseNote">${notes.join("　／　")}</small>`:"";
}
function sideLabels(teams){
 return teams.map((name,t)=>name+" 鯖先 ／ "+teams[1-t]+" ハンター先");
}
function openingFields(teams,opening,sidePlan){
 return `<div id="openingFields">
 <div class="pair">
 <label><span id="firstLabel">先攻（マップPICK）</span><select name="opening">${options(teams,opening)}</select></label>
 <label>前半の陣営<select name="sidePlan">
 <option value="">マップPICK後に選ぶ</option>${options(sideLabels(teams),sidePlan)}</select></label>
 </div>
 <p class="hint">後攻の <strong id="secondTeam">${esc(teams[1-opening])}</strong> <span id="secondHint">がマップBANと陣営選択を担当します。後半は陣営が交代します。</span></p></div>`;
}
function formatOpening(form,planned,fixed){
 form.querySelector("#firstLabel").textContent=planned?"先攻（後攻が陣営選択）":"先攻（マップPICK）";
 form.elements.sidePlan.options[0].textContent=planned?"開始時に選ぶ":"マップPICK後に選ぶ";
 form.querySelector("#secondTeam").parentElement.hidden=fixed;
 form.querySelector("#secondHint").textContent=planned?"が陣営選択を担当します。マップは事前指定済みです。":"がマップBANと陣営選択を担当します。後半は陣営が交代します。";
}
function bindOpening(teams){
 const form=modal.querySelector("form"), {opening,sidePlan}=form.elements;
 function refresh(){
  const names=teams.map((name,t)=>form.elements["t"+t]?.value.trim()||name);
  const labels=sideLabels(names);
  names.forEach((name,t)=>{
   opening.options[t].textContent=name;
   sidePlan.options[t+1].textContent=labels[t];
  });
  $("#secondTeam").textContent=names[1-opening.value];
 }
 form.addEventListener("input",e=>{if(["opening","t0","t1"].includes(e.target.name))refresh();});
 refresh();
}
function openingValues(f){
 return [+f.get("opening"),f.get("sidePlan")===""?null:+f.get("sidePlan")];
}
function editOpening(idx){
 const m=current(),i=Score.result(m).next;
 if(!m.bp||i<0||m.sets[i]?.draft?.length)return;
 dialog(setName(m,i)+(m.fixed?"　マップ先攻":"　先攻・後攻と陣営"),
  openingFields(m.teams,Draft.opening(m,i),m.sets[i]?.sidePlan)+
  (m.fixed?"<p>マップ選択の先攻は試合ごとに交代します。陣営は固定です。</p>":"<p>次のセットは今回の後攻チームが先攻になります。</p>"),
  "設定を保存",f=>commit(d=>Draft.configure(d.matches[idx],i,...openingValues(f))));
 bindOpening(m.teams);
 formatOpening(modal.querySelector("form"),!!Draft.planned(m.rules,i,m.bo),m.fixed);
 if(m.fixed){modal.querySelector("[name=sidePlan]").parentElement.hidden=true;$("#secondTeam").parentElement.hidden=true;}
}
function draftBoard(m,i){
 const a=Draft.read(m,i),n=a.next,r=Draft.round(m.rules||Draft.base(),i,m.bo);
 const step=a.log.length-a.start, num=a.end-a.start;
 const title=n ? ({map:"マップ",survivor:"サバイバー",hunter:"ハンター",side:"前半の"}[n.role]+(n.role==="side"?"":" ")+n.action) : "試合結果を入力";
 const turn=n?tag(n.actor,team(m,n.actor)):"";
 const mapBans=a.entries.filter(x=>x.role==="map"&&x.action==="BAN").map(x=>x.value);
 const row=(role,action,total)=>{
  const group=a.entries.filter(x=>x.k===a.k&&x.role===role&&x.action===action);
  const label=(role==="hunter"?"ハンター":"サバイバー")+" "+action;
  return total?`<div class="draftRow"><small>${label}</small><div>${Array.from({length:total},(_,j)=>{
    const x=group[j];
    return `<div class="slot ${!x&&j===group.length&&n?.role===role&&n.action===action?"focus":""}">${x?picture(x.value)+`<span>${esc(x.value)}</span>`:"◇"}</div>`;
   }).join("")}</div></div>`:"";
 };
 let choices="";
 if(n&&admin){
  if(n.role==="side")choices=`<div class="pickSide">${[n.actor,1-n.actor].map(t=>
    button("selectBP",team(m,n.actor)+(t===n.actor?" がサバイバー先（鯖先）":" がハンター先"),"outline",'data-value="'+t+'"')).join("")}
    <small>後半は自動で交代します。</small></div>`;
  else choices=`<div class="pool ${n.role}">${Catalog[n.role].map(c=>{
   const why=a.blocked.get(c.name);
   return `<button type="button" data-act="selectBP" data-value="${esc(c.name)}" ${why?"disabled":""}>${picture(c.name)}<span>${esc(c.name)}</span>${why?"<b>"+why+"</b>":""}</button>`;
  }).join("")}</div>`;
 }
 const isChar=!!a.map&&a.first!==undefined;
 return `${heading("試合進行",admin&&step>0?button("undoBP","一手戻す","outline"):"")}
 <section class="panel draft">
 <div class="draftTop"><div class="en">${stageName(m,i,a.k)}</div>
 <h3>${turn} ${esc(title)} ${n?.count>1?n.num+" / "+n.count:""}</h3>
 ${admin&&n?.action==="BAN"?button("selectBP","空白で進む","outline",'data-value="'+Draft.blankBan+'" title="この枠だけBANなしで確定します"'):""}
 <span>${step} / ${num}</span></div>
 <div class="progress"><i style="width:${step/num*100}%"></i></div>
 <div class="openingRow">
 ${a.preset?"<span>マップ指定済み</span>":`<span>先攻　${tag(a.mapTeam,team(m,a.mapTeam))}　マップPICK</span>`}
 <span ${a.preset&&m.fixed?"hidden":""}>後攻　${tag(1-a.mapTeam,team(m,1-a.mapTeam))}　${[Draft.mapBans(m.rules||Draft.base(),i,m.bo)&&"マップBAN",!m.fixed&&"陣営選択"].filter(Boolean).join("・")}</span>
 ${!isChar&&m.fixed?`<span>${team(m,0)} サバイバー ／ ${team(m,1)} ハンター</span>`:!isChar&&a.sidePlan!=null?`<span>${esc(sideLabels(m.teams)[a.sidePlan])}</span>`:""}
 ${admin&&!a.log.length&&!(m.fixed&&a.preset)?button("opening",m.fixed?"先攻を変更":"先攻・陣営を変更","outline"):""}
 </div>
 ${m.rules?reuseNote(m.rules,i,m.bo):""}
 <div class="mapRow">${mapBans.length?`<span>マップ BAN　${mapBans.map(esc).join(" ・ ")}</span>`:""}
 ${a.map?`<span>${picture(a.map)} ${a.preset?"指定":"PICK"}　${esc(a.map)}</span>`:""}${isChar?`<span>サバイバー　${tag(a.k?1-a.first:a.first,team(m,a.k?1-a.first:a.first))}　／　ハンター　${tag(a.k?a.first:1-a.first,team(m,a.k?a.first:1-a.first))}</span>`:""}</div>
 ${isChar?`<div class="slots">${row("survivor","BAN",r.survivor)}${row("survivor","PICK",4)}${row("hunter","BAN",r.hunter)}${row("hunter","PICK",1)}</div>`:""}
 ${Lineup.panel(m,i)}
 ${choices}
 ${!n&&admin?button("input",icon("pencil")+" "+(m.fixed?setName(m,i):sides[a.k])+"の結果を入力","gold"):""}
 ${!admin&&n?'<p>運営の選択を待っています。</p>':""}
 ${a.log.length?`<details class="trace"><summary>選択履歴</summary>${pastDraft(m,i)}</details>`:""}
 </section>`;
}
async function draftClick(b,idx){
 const i=Score.result(current()).next;
 if(i<0||!current().bp||busy)return;
 const frame=Draft.read(current(),i);
 const value=frame.next?.role==="side"?Number(b.dataset.value):b.dataset.value;
 const anchor=$(".draft").getBoundingClientRect().top;
 const scroll=$(".pool")?.scrollTop;
 formBase=state;busy=true;
 try{
  await commit(d=>Draft.apply(d.matches[idx],i,value,b.dataset.act==="undoBP"),"");
  const pool=$(".pool");
  if(pool && pool.classList.contains(frame.next?.role))pool.scrollTop=scroll||0;
  if($(".draft") && anchor<0) $(".draft").scrollIntoView({block:"start"});
 }catch(err){toast(err.message);}finally{busy=false;}
}
function draftRules(cfg,bo,target){
 const counts=Array.from({length:bo+Number(!Score.cumulative(target))},(_,i)=>Draft.mapBans(cfg,i,bo));
 const teams=target.teams||["チームA","チームB"],first=target.sets?Draft.opening(target,0):target.opening??0;
 return `<h3>事前BAN</h3>
 ${Object.entries(banLabels).map(([key,label])=>`<p>${label}　${cfg.blocked[key].map(esc).join("、")||"なし"}</p>`).join("")}
 <h3>マップと陣営</h3>
 <p>${Draft.planned(cfg,0,bo)?`第1回のマップは指定済みです。${target.fixed?"陣営は固定です。":esc(teams[1-first])+" が前半の陣営選択を担当し、後半は交代します。"} マップ指定のない回だけマップ選択を行います。`:target.fixed?`第1試合は ${esc(teams[first])} がマップPICK、相手がマップBANを担当します。マップの先攻は試合ごとに交代します。`:`第1セットは ${esc(teams[first])} が先攻（マップPICK）、${esc(teams[1-first])} が後攻（陣営選択）です。マップBANがある場合は後攻がPICK前にBANします。先攻はセットごとに交代し、各セットの開始前に変更できます。前後半は同じマップで陣営を交代します。`}</p>
 <p>マップBAN　${counts.some(Boolean)?"セット別":"全てオフ"}<br>マップの再使用　${restrictions[cfg.maps]}${!Score.cumulative(target)&&bo===9&&cfg.maps==="all"?"（延長のみ再使用可）":""}<br>サバイバーのグローバルBAN　${restrictions[cfg.global]}<br>ハンターのグローバルBAN　${restrictions[cfg.hunterGlobal??cfg.global]}</p>
 <h3>${target.fixed?"試合":"セット"}ごとの進行</h3>
 ${Array.from({length:counts.length},(_,i)=>{
    const r=Draft.round(cfg,i,bo);
    return `<div class="roundBlock"><strong>${target.fixed?setName(target,i):fmtRound(i,bo)}</strong>　${Draft.planned(cfg,i,bo)?"指定マップ "+esc(Draft.planned(cfg,i,bo)):"マップBAN "+(counts[i]?counts[i]+"枚":"オフ")} ／ サバイバーBAN ${r.survivor}人 ／ ハンターBAN ${r.hunter}人${reuseNote(cfg,i,bo)}<small>${formatOrder(r)}</small></div>`;
 }).join("")}
 <p><a href="${wikiBase}BP规则" target="_blank" rel="noopener noreferrer">初期設定で参考にした大会ルール ↗</a></p>`;
}
