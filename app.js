"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = i => String(i).padStart(2,"0");
const date = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format(new Date());
const names = [null,"物語の迷宮","夏の蓮池","春のピクニック","ハロウィン","水晶宮","午後の窓辺","星の渦","南の島","占い師と梟"];
const maps = [...Catalog.map.map(c=>c.name),"黄金の石窟","ホワイトサンド精神病院","クレイバーグ競馬場"];
const normalizeMap = value => value==="不帰の森" ? "罪の森" : value;
const sides = ["前半","後半"];
const tabs = {home:"スコアボード", history:"対戦履歴",rules:"大会ルール"};
const modal = $("#modal");
const cloud = Room.shared;

const storageKey = "manorCup.v1:"+location.pathname;
const blank = () => ({title:"荘園カスタム杯",art:9,matches:[],rev:0,updated:0});
let state = blank(), selected = null, admin = !cloud, ready = !cloud;
let page = "home", toastTimer, formBase, busy = false;
const current = () => state.matches[selected ?? state.matches.length-1];
const team = (m,t) => esc(m.teams[t]);
const setName = (m,i) => m.fixed?"第"+(i+1)+"試合":i === m.bo ? "延長戦" : "SET "+pad(i+1);
const stageName=(m,i,k)=>setName(m,i)+(m.fixed?" / 全"+m.bo+"試合":"　"+sides[k]);
const gameParts=m=>m.fixed?["試合結果"]:sides;
const artUrl = i => "./art/"+i+".jpg";
const button = (action,text,cls="",attrs="") => `<button type="button" class="${cls}" data-act="${action}" ${attrs}>${text}</button>`;
const heading = (title,action="") => `<div class="heading"><h2>${title}</h2><i></i>${action}</div>`;
const chip = s => `<span class="chip ${["進行中","延長戦","判定待ち"].includes(s)?"live":s==="終了"?"final":""}">${esc(s)}</span>`;
const tag = (t,n) => `<span class="c${t}">${n}</span>`;
const options = (arr,val) => arr.map((x,i)=>`<option value="${i}" ${val===i?"selected":""}>${esc(x)}</option>`).join("");
const suggestions = arr => [...new Set(arr.filter(Boolean))].map(x=>`<option value="${esc(x)}"></option>`).join("");
const list = (id,arr) => `<datalist id="${id}">${suggestions(arr)}</datalist>`;
const recordedPlayers=()=>state.matches.flatMap(x=>x.sets.flatMap(y=>(y.details||[]).flatMap(d=>d?.players||[])));
function refreshSuggestions(){
 const teams=modal.querySelector("#teams");
 if(teams)teams.innerHTML=suggestions(state.matches.flatMap(m=>m.teams));
 const players=modal.querySelector("#players");
 if(!players)return;
 const known=recordedPlayers();
 players.innerHTML=suggestions(known.map(p=>p.name));
 modal.querySelector("#chars").innerHTML=suggestions(known.map(p=>p.char));
}
function toast(t) {
 clearTimeout(toastTimer);
 $("#notice").textContent=t;
 toastTimer=setTimeout(()=>$("#notice").textContent="",3800);
}
const artField={home:"art",history:"historyArt",rules:"rulesArt"};
function pageArt(values,key){
 const home=values.art;
 const history=values.historyArt||(home===7?4:7);
 const rules=values.rulesArt||[6,2,5].find(i=>i!==home&&i!==history);
 return {home,history,rules}[key];
}
function render(){
 if(Broadcast.active)return Broadcast.render(state);
 page = Object.hasOwn(tabs,location.hash.slice(1).split("~")[0]) ? location.hash.slice(1).split("~")[0] : "home";
 const m = current();
 $(".brand").href="#home"+Room.suffix;
 document.title = state.title+" | 荘園記録室";
 $("#nav").innerHTML = Object.entries(tabs).map(([k,v])=>`<a href="#${k}${esc(Room.suffix)}" ${page===k?'aria-current="page"':""}>${v}</a>`).join("");
 $("#actions").innerHTML = `<span class="roomNote">${esc(cloud?Room.label:"端末内のみ")}</span>`+
  (cloud&&Room.castLink("cast")?`<a class="outline castLink" href="${esc(Room.castLink("studio")||Room.castLink("cast"))}" target="_blank" rel="noopener noreferrer">${icon("eye",17)} ${admin?"配信・同期":"配信"}</a>`:"")+
  (!admin?'<span class="chip">観戦専用</span>':button("share",icon("share",16)+" 共有","outline")+
    button("settings",icon("gear",21),"plain",'aria-label="運営設定" title="運営設定"'));
 const hero = $("#hero");
 const art=pageArt(state,page);
 const changed=hero.dataset.page!==page;
 if(changed||Number(hero.dataset.art)!==art){
  hero.dataset.page=page;
  hero.dataset.art=art;
  hero.style.setProperty("--art","url("+artUrl(art)+")");
  if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
   hero.animate([{opacity:.58},{opacity:1}],{duration:360,easing:"ease-out"});
   if(changed)$("#content").animate([{opacity:.45,transform:"translateY(5px)"},{opacity:1,transform:"none"}],{duration:240,easing:"ease-out"});
  }
 }
 const title=esc(state.title);
 hero.innerHTML = `<div class="wrap intro"><div class="kicker en">Identity V</div>
 <h1>${admin?button("rename","<span>"+title+"</span>"+icon("pencil",20),"editTitle",'title="大会名を変更" aria-label="大会名を変更　'+title+'"'):title}</h1>
 ${m ? `<div class="meta">${icon("date",16)}${esc(m.date.replaceAll("-","."))}<b></b>${icon("swords",17)}${Score.format(m)}<b></b>${icon("cup",17)}第${(selected ?? state.matches.length-1)+1}対戦</div>`:""}</div>`;
 $("#content").innerHTML = page==="rules" ? rules() : page==="history" ? historyPage() : m ? board(m) :
   `<section class="panel empty lobby"><h2>${admin?"第1対戦の準備":"対戦開始までお待ちください"}</h2>${admin ? `<p>${Score.format(state.preset||{bo:3})}　／　${state.preset?.bp===false?"結果のみ入力":"BAN・PICKあり"}　／　${esc(Score.label(state.preset?.rules))}</p><div class="lobbyBtns">${button("custom",icon("gear",16)+" カスタム設定","outline")}${newButton()}</div>`:"対戦が決まると、この画面に表示されます。"}</section>`;
 if(cloud&&admin&&!state.rev&&page==="home"&&localRecord()){
  $("#content").insertAdjacentHTML("afterbegin",`<div class="past">この端末に以前の記録があります。${button("importLocal","共有先にコピー","outline")}</div>`);
 }
 $("#foot").innerHTML = `<button class="text" data-act="analysis">試合後分析</button><span>第五人格 非公式　<a href="https://wiki.biligame.com/dwrg/首页" rel="noreferrer" target="_blank">画像出典　BWIKI 夜莺小姐档案馆 ↗</a></span><span>${cloud ? (Room.online?(admin?"共同管理・自動更新":"観戦専用・自動更新"):"再接続中・保存不可"):"端末内のみ・未共有"}${state.updated?"　最終更新 "+new Date(state.updated).toLocaleTimeString("ja-JP"):""}</span>`;
}
const newButton = () => button("new",icon("plus")+"対戦を作成","gold");
function board(m) {
 const r = Score.result(m);
 const side = t => `<div class="team c${t}"><div><div class="en">${m.fixed?(t?"HUNTER":"SURVIVORS"):"TEAM "+(t?"B":"A")}</div><strong>${team(m,t)}</strong></div></div>`;
 const mainAction = admin && (!m.bp||r.judge||r.done) ? r.judge && !r.done ? button("judge","勝者を判定","gold") : r.done ? newButton() : button("input",icon("pencil",16)+"結果を入力","gold") : "";
 const winner = r.done ? `<div class="verdict">${icon("cup")} ${r.winner<0?"引き分け":team(m,r.winner)+" の勝利"}　${r.reason} ${r.judge ? esc(m.reason) : ""} ${admin && r.judge?button("judge","変更","text"):""}</div>`:"";
 return `${selected!==null ? '<div class="past">履歴を表示中　'+button("latest","最新の対戦に戻る","text")+'</div>':""}
 <section class="scoreboard">
 ${side(0)}
 <div class="center">${chip(r.status)}<div class="score${Score.cumulative(m)?" fixedTotal"+(Math.max(...r.total)>99?" large":""):""}" aria-label="${Score.cumulative(m)?"合計得点":"勝利セット数"}"><span>${Score.cumulative(m)?r.total[0]:r.wins[0]}</span><i>:</i><span>${Score.cumulative(m)?r.total[1]:r.wins[1]}</span></div>
 ${Score.cumulative(m)?`<div class="seriesProgress">累計PT　${r.done?m.bo:r.next}/${m.bo} ${m.fixed?"試合":"セット"}</div>`:`<div class="total${Math.max(...r.total)>99?" wideScore":""}">${tag(0,r.total[0])} <small>合計得点</small> ${tag(1,r.total[1])}</div>`}</div>
 ${side(1)}
 </section>${winner}
 ${m.fixed&&!r.done?`<div class="past seriesTarget"><b>${setName(m,r.next)}</b>${Score.goalLabel(m)}
  ${m.goal?`<strong>${r.total[m.goalTeam]>=m.goal?"目標達成":"あと "+(m.goal-r.total[m.goalTeam])+"点"}</strong>
  <progress aria-label="目標達成度" value="${r.total[m.goalTeam]}" max="${Number(m.goal)}"></progress>`:""}</div>`:""}
 ${m.rules?.scoring?`<div class="past">配点　${esc(Score.label(m.rules))}</div>`:""}
  ${r.next>=0&&m.sets[r.next]?.readScore?`<div class="past">映像解析　${gameParts(m)[m.sets[r.next].readScore.k]}・${Number(m.sets[r.next].readScore.escapes)}人脱出（仮集計）　${admin?"未確定の選択と結果を確認してください。":"運営の確認待ち"}</div>`:""}
  ${r.next>=0?(m.bp?draftBoard(m,r.next):Lineup.panel(m,r.next)):""}
 ${heading(m.fixed?"試合別結果":"セット別結果",mainAction)}
 <div class="cards">${r.rows.map((row,i)=>{
  const s = m.sets[i] || Score.emptySet(Draft.planned(m.rules,i,m.bo)), mapImage=Catalog.map.find(c=>c.name===s.map);
  const has = row.halves.some(Boolean);
  const scores = [0,1].map(t=>`<div class="breakdown"><strong class="c${t}">${team(m,t)}</strong>${row.halves.map((h,k)=>`<span title="${s.first===k ? t===0?"サバイバー":"ハンター" : t===1?"サバイバー":"ハンター"}">${h?h[t]:"–"}</span>`).join("")}<b class="${row.pts[t]>row.pts[1-t]?"best":""}">${has?(m.fixed?row.cumulative[t]:row.pts[t]):"–"}</b></div>`).join("");
  return `<button class="setcard ${row.status==="進行中"?"active":""}" data-act="detail" data-i="${i}">
  <div class="scene" style="${mapImage?`background-image:url(${mapImage.src})`:""}"><div class="en">${setName(m,i)}</div>${chip(row.status)}<h3>${esc(s.map||"マップ未定")}</h3></div>
  <div class="lines${m.fixed?" seriesLines":""}"><div class="breakdown labels"><span>チーム</span>${m.fixed?"<span>獲得点</span><span>累計</span>":"<span>前半</span><span>後半</span><span>合計</span>"}</div>${scores}</div>
  <div class="linkrow">${!m.bp && !has && admin && row.status!=="実施なし"?"マップ・結果を設定":"試合詳細"}${icon("right",14)}</div></button>`;
 }).join("")}</div>
 ${admin?`<div class="bottom">${button("editMatch",icon("pencil",15)+"対戦設定","text")}${m===state.matches.at(-1)?button("upNext","次戦予告","outline"):""}${!r.done?newButton():""}</div>`:""}`;
}
function editPreview(){
 const count=state.matches.length;
 dialog("配信の次戦予告",`<p>この対戦が終わると、待機画面に表示します。両方を空にして保存すると予告を解除します。</p>
 <div class="pair">${[0,1].map(i=>`<label>チーム${i?"B":"A"}<input name="next${i}" list="nextTeams" maxlength="22" value="${esc(state.upNext?.[i])}"></label>`).join("")}</div>
 ${list("nextTeams",state.matches.flatMap(m=>m.teams))}${Lineup.fields(state.upNext||[])}`,"予告を保存",f=>{
  const teams=[0,1].map(i=>f.get("next"+i).trim());
  if(teams.some(Boolean)&&(!teams.every(Boolean)||teams[0]===teams[1]))throw Error("異なるチーム名を2つ入力してください。");
  if(state.matches.length!==count)throw Error("対戦が変わりました。予告を開き直してください。");
  return commit(d=>{if(teams[0])Lineup.save(d,teams,f);d.upNext=teams[0]?teams:null;});
 });
 Lineup.bind("next");
}
function historyPage(){
 return heading("対戦履歴",admin?newButton():"") + (state.matches.map((m,i)=>{
 const r=Score.result(m);
 return `<button class="panel record" data-act="pick" data-i="${i}"><span>${esc(m.date)}　${Score.format(m)}</span>${chip(r.status)}
 <strong>${tag(0,team(m,0))}　${(Score.cumulative(m)?r.total:r.wins).join(" : ")}　${tag(1,team(m,1))}</strong>
 <span>${Score.cumulative(m)?Score.goalLabel(m):"合計 "+r.total.join(" : ")}　${r.done?r.winner<0?"引き分け":team(m,r.winner)+" 勝利":""}</span>${icon("right")}</button>`;
 }).reverse().join("")||"<p>まだ対戦がありません。</p>");
}
modal.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
function dialog(title,body,save="",fn){
 if (modal.open) modal.close();
 delete modal.dataset.detail;
 formBase = state;
 modal.innerHTML = `<form><div class="title"><h2 id="dialog-title">${title}</h2>${button("close",icon("close",22),"plain",'aria-label="閉じる"')}</div>
 <div class="body">${body}</div><div class="error" role="alert"></div>
 ${save?`<div class="buttons">${button("close","キャンセル","outline")}<button class="gold" type="submit">${save}</button></div>`:""}</form>`;
 modal.querySelector("form").onsubmit = async e=>{
  e.preventDefault();
  if(!fn || busy)return;
  busy=true;
  const btn=modal.querySelector('[type=submit]');
  const form=e.target;
  btn.disabled=true;
  form.inert=true;
  form.setAttribute("aria-busy","true");
  try { await fn(new FormData(form)); if(form.isConnected)modal.close(); }
  catch(err) {
   if(form.isConnected&&modal.open)form.querySelector(".error").textContent=err.message;
   else toast(err.message);
  }
  finally{ busy=false; form.inert=false; form.removeAttribute("aria-busy"); btn.disabled=false; }
 };
 modal.showModal();modal.scrollTop=0;
}
// A dialog keeps the snapshot it opened on. Only merge independent records.
function mergeChanges(base,draft,latest){
 const conflict=()=>{throw Error("他の管理者が同じ項目を更新しました。今回の変更は保存されていません。最新の記録を開き直してください。");};
 // Postgres JSONB may return object keys in a different order.
 const equal=(a,b)=>{
  if(a===b)return true;
  if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
 };
 // Treat score changes and individual outcomes as one unit. Separate player slots
 // can be combined while the same draft advances on the capture PC.
 function combine(old,mine,theirs){
  if(equal(old,mine)||equal(mine,theirs))return theirs;
  if(equal(old,theirs))return mine;
  conflict();
 }
 function mergeMatch(old,mine,theirs){
  if(equal(old,theirs)||equal(mine,theirs))return mine;
  if(!old.sets)conflict();
  const structure=m=>({...m,sets:m.sets.map(({details,halves,hunterScores,draft,...s})=>s)});
  if(!equal(structure(old),structure(mine))||!equal(structure(old),structure(theirs)))conflict();
  const result=structuredClone(theirs);
  old.sets.forEach((base,i)=>{
   const left=mine.sets[i],right=theirs.sets[i],dest=result.sets[i];
   if(equal(base,left)||equal(left,right))return;
   if(equal(base,right)){result.sets[i]=left;return;}
   const log=base.draft||[],next=combine(log,left.draft||[],right.draft||[]);
   const advanced=!equal(log,next);
   if(advanced){
    // Only append character decisions. Never reassign across undo, side or score changes.
    if(!old.bp||!base.map||next.length<=log.length||!equal(log,next.slice(0,log.length))||
       !equal(base.halves,left.halves)||!equal(base.halves,right.halves))conflict();
    dest.draft=next;
   }
   const outcomes=s=>[s.halves,s.hunterScores,...[0,1].map(k=>Array.from({length:4},(_,j)=>s.details?.[k]?.players[j].out||""))];
   const [counts,hunterScores,...outs]=combine(outcomes(base),outcomes(left),outcomes(right));
   dest.halves=counts;
   if(hunterScores)dest.hunterScores=hunterScores;
   dest.details=[0,1].map(k=>{
    const entries=[base,left,right].map(s=>s.details?.[k]);
    const field=read=>combine(...entries.map(x=>read(x)||""));
    const players=Array.from({length:5},(_,j)=>{
     const [name,char]=advanced?[field(x=>x?.players[j].name),field(x=>x?.players[j].char)]:
      combine(...entries.map(x=>[x?.players[j].name||"",x?.players[j].char||""]));
     return {name,char,out:outs[k][j]||""};
    });
    const starters=players.slice(0,4).map(p=>p.name).filter(Boolean);
    if(old.bp&&new Set(starters).size!==starters.length)conflict();
    const time=field(x=>x?.time),banS=field(x=>x?.banS),banH=field(x=>x?.banH);
    return time||banS||banH||players.some(p=>p.name||p.char||p.out)?{time,banS,banH,players}:null;
   });
  });
  Score.result(result);
  return result;
 }
 if(base.rev===latest.rev)return draft;
 const out=structuredClone(latest);
 for(const k of ["title","art","historyArt","rulesArt","preset","upNext","rosters"]){
  if(k==="upNext"&&(!equal(base[k],draft[k])&&latest.matches.length!==base.matches.length||
   base.matches.length!==draft.matches.length&&!equal(base[k],latest[k])))conflict();
  if(equal(base[k],draft[k]))continue;
  if(!equal(base[k],latest[k])&&!equal(draft[k],latest[k]))conflict();
  out[k]=draft[k];
 }
 if(!equal(base.matches,draft.matches)){
  if(equal(base.matches,latest.matches))out.matches=draft.matches;
  else{
   if(base.matches.length!==draft.matches.length||latest.matches.length!==base.matches.length)conflict();
   base.matches.forEach((old,i)=>{
    if(equal(old,draft.matches[i]))return;
    out.matches[i]=mergeMatch(old,draft.matches[i],latest.matches[i]);
   });
  }
 }
 return equal(out,latest)?latest:out;
}
async function commit(change,msg="保存しました",requireEmpty=false){
 if(!admin || !ready) throw Error("運営権限を確認してください。");
 const base=formBase,draft=structuredClone(base);
 change(draft);
 for(let attempt=0;attempt<3;attempt++){
  if(requireEmpty&&state.rev!==0)throw Error("すでに共有先に記録があります。コピーを中止しました。");
  const prev=state.rev;
  const d=mergeChanges(base,draft,state);
  if(d===state){toast("同じ内容がすでに保存されています。");return;}
  d.rev=prev+1;d.updated=Date.now();
  if(cloud){
   if(!await Room.write(d,prev))continue;
  }else{
   const saved=JSON.parse(localStorage.getItem(storageKey)||"null");
   if((saved?.rev||0)!==prev)throw Error("他の画面で更新されました。再読み込みしてください。");
   localStorage.setItem(storageKey,JSON.stringify(d));
  }
  if(d.rev>state.rev){state=d;render();}
  toast(msg);return;
 }
 throw Error("更新が重なりました。最新の内容を確認して、もう一度保存してください。");
}
function localRecord(){
 try{
  const data=JSON.parse(localStorage.getItem(storageKey)||"null");
  if(data?.rev>0&&Array.isArray(data.matches)&&!data.sample)return data;
 }catch{}
}
function importLocal(){
 const local=localRecord();
 if(!local||state.rev!==0)return toast("空の共有先にのみコピーできます。");
 dialog("端末の記録をコピー",`<p>「${esc(local.title)}」の${local.matches.length}対戦と設定を共有サーバーにコピーします。選手名を含む全試合の記録がリンクを持つ人に表示されます。端末の元データは残ります。</p>`,"コピーする",()=>commit(d=>{
  d.title=local.title;d.art=local.art;
  for(const k of ["historyArt","rulesArt"])if(local[k])d[k]=local[k];d.matches=local.matches;
  if(local.preset)d.preset=local.preset;
  if(local.rosters)d.rosters=local.rosters;
  if(local.upNext)d.upNext=local.upNext;
 },"共有サーバーへコピーしました",true));
}
const titleField=value=>`<label>大会名<input name="title" maxlength="36" value="${esc(value)}" required></label>`;
function readTitle(f){
 const title=f.get("title").trim();
 if(!title)throw Error("大会名を入力してください。");
 return title;
}
function renameTournament(){
 dialog("大会名を変更",titleField(state.title),"保存",f=>commit(d=>{
  d.title=readTitle(f);
 },"大会名を変更しました"));
 const input=modal.querySelector('[name="title"]');
 input.focus();
 input.select();
}
function settings(values=state,base=state){
 const galleries=Object.entries(artField).map(([key,field])=>{
  const selectedArt=pageArt(values,key);
  return `<div class="gallery" data-gallery="${key}" ${key===page?"":"hidden"}>${[9,7,4,1,2,3,5,6,8].map(i=>`<label><input type="radio" name="${field}" value="${i}" ${selectedArt===i?"checked":""}><img src="${artUrl(i)}" alt="${names[i]}" loading="lazy"><span>${names[i]}</span></label>`).join("")}</div>`;
 }).join("");
 dialog("大会設定",`${titleField(values.title)}
 <div class="tools">${current()?button("imageExport","結果を画像で保存（PNG）","outline"):"<small>対戦を作成すると、結果を画像で保存できます。</small>"}</div>
 <h4>ページごとの背景</h4>
 <div class="ruleTypes galleryTabs">${Object.entries(tabs).map(([key,label])=>`<button type="button" data-art-page="${key}" aria-pressed="${key===page}">${label}</button>`).join("")}</div>
 ${galleries}
 <div class="tools">${button("custom","カスタム設定","outline")}${newButton()}${current()?button("editMatch","対戦設定","outline"):""}</div>
 <p>${cloud?"管理・観戦リンクを持つ人には選手名を含む記録が表示されます。":"データはこのブラウザだけに保存されます。"}</p>`,"設定を保存",f=>commit(d=>{
 d.title=readTitle(f);
 for(const [key,field] of Object.entries(artField)){
  const value=Number(f.get(field));
  if(value!==pageArt(base,key))d[field]=value;
 }
 }));
 formBase=base;
 $(".galleryTabs").onclick=e=>{
  const key=e.target.dataset.artPage;
  if(!key)return;
  for(const b of modal.querySelectorAll("[data-art-page]"))b.setAttribute("aria-pressed",String(b.dataset.artPage===key));
  for(const box of modal.querySelectorAll("[data-gallery]"))box.hidden=box.dataset.gallery!==key;
 };
}
function detail(i){
 const m=current(), s=m.sets[i]||Score.emptySet(Draft.planned(m.rules,i,m.bo)), r=Score.result(m), row=r.rows[i];
 const section = gameParts(m).map((side,k)=>{
   const d=s.details?.[k], t=Number(s.first!==k), n=s.halves[k];
   return `<section class="half"><h3>${side}　${n===-1?"未入力":(m.rules?.scoring==="chairs"?n+"回吊り":m.rules?.scoring==="direct"?"直接入力":n+"人脱出")+"　"+row.halves[k].join(" : ")}</h3>
   <p>サバイバー　${tag(t,team(m,t))}　／　ハンター　${tag(1-t,team(m,1-t))}</p>
   ${d?`<div class="scroll"><table><tr><th>陣営</th><th>選手</th><th>キャラ</th><th>結果</th></tr>${d.players.map((p,j)=>`<tr><td>${j===4?"ハンター":"サバイバー"}</td><td>${esc(p.name)||"–"}</td><td>${esc(p.char)||"–"}</td><td>${j===4 && n>=0?Score.manual(m.rules)?row.halves[k][1-t]+"点":4-n+"捕獲":esc(p.out)||"–"}</td></tr>`).join("")}</table></div>
   <p>サバイバーBAN　${esc(d.banS)||"–"}<br>ハンターBAN　${esc(d.banH)||"–"}<br>試合時間　${esc(d.time)||"–"}</p>`:""}</section>`;
 }).join("");
 dialog(setName(m,i)+"　"+esc(s.map||"マップ未定"),(m.bp?pastDraft(m,i):"")+section+(admin&&(!m.bp||s.halves[0]>=0)&&row.status!=="実施なし"?button("input",icon("pencil")+"記録を編集","gold",'data-i="'+i+'"'):""));
 modal.dataset.detail=i;
}
function editSet(i){
 const m=current(), idx=selected??state.matches.length-1, s=structuredClone(m.sets[i]||Score.emptySet(Draft.planned(m.rules,i,m.bo)));
 const locked=m.bp && (i>Score.result(m).next && Score.result(m).next>=0 || !s.halves.some(n=>n>=0) && Draft.read(m,i).next);
 if(locked)return toast("先にBAN・PICKを完了してください。");
 const pending=!m.fixed&&m.bp && (s.halves[0]<0 || !!Draft.read(m,i).next);
 const manual=Score.manual(m.rules),direct=m.rules?.scoring==="direct";
 function readScores(f,preview=false){
  const read=key=>f.get(key)===""||!f.has(key)?-1:Number(f.get(key));
  const halves=[read("n0"),read("n1")];
  if(!direct)return {halves};
  const hunterScores=[read("h0"),read("h1")];
  for(const k of [0,1])if((halves[k]<0)!==(hunterScores[k]<0)){
   if(!preview)throw Error(gameParts(m)[k]+"の両陣営の得点を入力してください。未入力に戻す場合は両方を空にします。");
   halves[k]=-1;
  }
  return {halves,hunterScores};
 }
 if(!manual&&s.readScore&&s.halves[s.readScore.k]===-1)s.halves[s.readScore.k]=s.readScore.escapes;
 const known=recordedPlayers();
 const halves = gameParts(m).map((side,k)=>{
 if(pending && k===1)return '<p>後半の結果は後半のBAN・PICKが終わると入力できます。</p>';
 const d=s.details?.[k];
 const player = j=>{
   const p=d?.players[j],key=k+"-"+j;
   return `<div class="player ${p?.char&&imageFor(p.char)?"withIcon":""}"><input name="p${key}" aria-label="選手名" value="${esc(p?.name)}" maxlength="28" list="players" placeholder="選手名">${picture(p?.char,"tiny")}<input ${m.bp?"readonly":""} name="c${key}" aria-label="キャラ名" value="${esc(p?.char)}" maxlength="28" placeholder="キャラ名" list="chars">
   ${j===4?"<span>ハンター</span>":`<select aria-label="個人の結果" data-out="${k}" name="o${key}">${options(["未記録","脱出","脱落"],["","脱出","脱落"].indexOf(p?.out||""))}</select>`}</div>`;
 };
 const numeric=(label,name,value,max)=>`<label>${label}<input type="number" inputmode="numeric" min="0" max="${max}" step="1" name="${name+k}" placeholder="未入力" value="${value>=0?Number(value):""}"></label>`;
 return `<section class="half"><h3>${side}<small id="role${k}"></small></h3>
 ${direct?`<div class="pair">${numeric("サバイバー得点","n",s.halves[k],999)}${numeric("ハンター得点","h",s.hunterScores?.[k],999)}</div>`:
 manual?`<div class="chairEntry">${numeric("ハンターの吊り数","n",s.halves[k],99)}
   <button type="button" class="outline" data-step="-1" aria-label="${side}の吊り数を減らす">−</button>
   <button type="button" class="outline" data-step="1" aria-label="${side}の吊り数を増やす">＋</button>
   <button type="button" class="text" data-step="clear">未入力に戻す</button></div>`:
 `<div class="escape">脱出人数<div class="choices">${[0,1,2,3,4,-1].map(n=>`<label><input type="radio" name="n${k}" value="${n}" ${s.halves[k]===n?"checked":""}><span>${n===-1?"未入力":n}</span></label>`).join("")}</div></div>`}
 <div class="preview" id="pt${k}"></div>
 <details><summary>選手・キャラ・個人結果・BAN・時間</summary>
 <h4>サバイバー</h4>${[0,1,2,3].map(player).join("")}<h4>ハンター</h4>${player(4)}
 <div class="pair"><label>サバイバーBAN<input ${m.bp?"readonly":""} name="bs${k}" maxlength="140" value="${esc(d?.banS)}" placeholder="読点で区切る"></label>
 <label>ハンターBAN<input ${m.bp?"readonly":""} name="bh${k}" maxlength="140" value="${esc(d?.banH)}"></label></div>
 <label>試合時間<input name="time${k}" maxlength="16" placeholder="04:32" value="${esc(d?.time)}"></label>
 </details></section>`;
 }).join("");
 dialog(setName(m,i)+"　結果入力",`
 <div class="pair"><label>マップ<input ${m.bp||Draft.planned(m.rules,i,m.bo)?"readonly":""} name="map" maxlength="32" list="maps" value="${esc(s.map)}" placeholder="選択または入力"></label>
 ${m.fixed?`<div class="seriesProgress">${Score.goalLabel(m)}</div>`:`<label>前半の陣営<select ${m.bp?"disabled":""} name="first">${options(sideLabels(m.teams),s.first)}</select></label>`}</div>
 ${list("maps",maps)}${list("players",known.map(p=>p.name))}${list("chars",known.map(p=>p.char))}
 ${manual?`<p>${esc(Score.label(m.rules))}　空欄は未入力です。0点の場合も「0」を入力してください。</p>`:""}
 ${halves}<p>${manual?"個人結果は得点に影響しません。":"個人結果を4人分選ぶと脱出人数に反映します。"}${m.fixed?"":"前半だけでも保存できます。"}</p>`,cloud?"保存して共有":"結果を保存",f=>commit(d=>{
 const a=d.matches[idx], first=m.fixed?0:m.bp?s.first:Number(f.get("first")), scores=readScores(f),counts=scores.halves;
 if(m.bp && ((counts[0]<0 && Draft.read(m,i).entries.some(x=>x.k===1)) || (counts[m.fixed?0:1]<0 && a.sets.slice(i+1).some(z=>z.draft?.length))))
   throw Error("後のBAN・PICKが始まっています。先にその選択を戻してください。");
 const details=[0,1].map(k=>{
   if(k===1&&m.fixed)return null;
   if(k===1 && pending)return s.details?.[1]||null;
   const players=[0,1,2,3,4].map(j=>{
    const key=k+"-"+j;
    return {name:f.get("p"+key).trim(),char:f.get("c"+key).trim(),out:["","脱出","脱落"][+f.get("o"+key)]};
   });
   const n=counts[k], how=x=>players.filter(p=>p.out===x).length;
   if(!manual&&((n<0 && players.some(p=>p.out)) || (n>=0 && (how("脱出")>n || how("脱落")>4-n))))
    throw Error(gameParts(m)[k]+"の脱出人数と個人結果が一致しません。個人結果の欄を確認してください。");
   const entry={players,banS:f.get("bs"+k).trim(),banH:f.get("bh"+k).trim(),time:f.get("time"+k).trim()};
   return players.some(p=>p.name||p.char||p.out)||entry.banS||entry.banH||entry.time ? entry : null;
 });
 a.sets[i]={...s,first,map:Draft.planned(m.rules,i,m.bo)||normalizeMap(f.get("map").trim()),...scores,details};
 delete a.sets[i].readScore;
 delete a.sets[i].autoSeats;
 if(first!==s.first || String(counts)!==String(s.halves)||String(scores.hunterScores)!==String(s.hunterScores)){delete a.decision;delete a.reason;}
 const r=Score.result(a);
 if(m.fixed&&r.next===i+1)Lineup.prepare(d,a,r.next);
 if(!r.extra && a.sets.length>a.bo){
   if(a.sets[a.bo].details?.some(Boolean)||a.sets[a.bo].draft?.length)throw Error("先に延長戦の選手記録を取り消してください。");
   a.sets.length=a.bo;
 }
 }));
 const form=modal.querySelector("form");
 function preview(e){
   const k=e?.target.dataset.out;
   if(!manual&&k!==undefined){
    const values=[...form.querySelectorAll('[data-out="'+k+'"]')].map(v=>+v.value);
    if(values.every(Boolean))form.elements["n"+k].value=String(values.filter(v=>v===1).length);
   }
   const first=m.fixed?0:+form.elements.first.value, scores=readScores(new FormData(form),true);
   for(const k of [0,1]){
    if(k===1&&(m.fixed||pending))continue;
    const invalid=manual&&(!form.elements["n"+k].validity.valid||direct&&!form.elements["h"+k].validity.valid);
    const t=Number(first!==k), pts=invalid?null:Score.half({first,...scores},k,m.rules);
    $("#role"+k).innerHTML="サバイバー　"+tag(t,team(m,t))+"　／　ハンター　"+tag(1-t,team(m,1-t));
    $("#pt"+k).innerHTML=pts?tag(0,team(m,0)+"　"+pts[0])+"　:　"+tag(1,pts[1]+"　"+team(m,1)):"";
   }
 }
 form.onclick=e=>{
  const step=e.target.dataset.step;
  if(step===undefined)return;
  const field=e.target.closest(".chairEntry").querySelector("input");
  field.value=step==="clear"?"":Math.max(0,Math.min(99,Math.trunc(Number(field.value))+Number(step)));
  preview();
 };
 if(manual)form.oninput=preview;
 form.onchange=preview;preview();
}
function share(){
 if(!cloud)return dialog("共同管理と観戦",`<p>現在はこの端末だけに保存しています。共同管理には主催者の専用管理リンクで入り、右上の「共有」を開いてください。</p><p>主催者は専用ファイル「manor-links.html」から管理画面を開けます。以前の記録は共有先が空のときにコピーできます。</p>`);
 const field=(id,label,url)=>`<label>${label}<div class="linkField"><input readonly id="url${id}" value="${esc(url)}">${button("copy","コピー","outline",'data-i="'+id+'"')}</div></label>`;
 dialog("大会リンクを共有",`
 ${field(1,"観戦リンク ・ 閲覧専用",Room.link(true))}
 <p>参加者にはこちらを渡してください。全試合の進行と選手名・結果を自動更新します。</p>
 <a class="outline" href="${esc(Room.link(true))}" target="_blank" rel="noopener noreferrer">観戦画面を開く</a>
 <hr>
 ${Room.castLink("studio")?`<a class="gold" href="${esc(Room.castLink("studio"))}" target="_blank" rel="noopener noreferrer">配信・同期を開く（管理者専用）</a><p>管理権限を含みます。配信PCで「映像解析」を開くと、BAN・PICKと得点の自動登録を開始できます。参加者には送らないでください。</p>`:""}
 ${field(2,"配信用リンク ・ 閲覧専用（自動登録なし）",Room.castLink("cast"))}
 <p>配信PCでこのリンクを開き、第五人格のウィンドウを選んでください。OBS用のURLも配信画面からコピーできます。</p>
 <a class="outline" href="${esc(Room.castLink("cast"))}" target="_blank" rel="noopener noreferrer">配信画面を開く</a>
 <hr>
 <details><summary>管理リンクを表示 ・ 運営メンバー専用</summary>
 <p>このリンクを持つ人は、どの端末からでも同じ大会の設定・記録の編集や削除ができます。参加者への転送や公開は避けてください。</p>
 ${field(0,"管理リンク ・ 共同編集",Room.link(false))}</details>
 <p>主催者が画面を閉じても共有は続きます。同じ項目で変更が重なると、先に保存した内容を優先します。</p>`);
}
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-act]");
 if(!b||busy)return;
 if(e.detail>1&&["selectBP","undoBP"].includes(b.dataset.act))return;
 const act=b.dataset.act, i=Number(b.dataset.i), idx=selected??state.matches.length-1;
 if(act==="analysis")return Analysis.analysis();
 if(act==="close")return modal.close();
 if(act==="share"&&admin)return share();
 if(act==="copy"&&admin){
   $("#url"+i).select();
   try{await navigator.clipboard.writeText($("#url"+i).value);b.textContent="コピーしました";}catch{b.textContent="選択したURLをコピーしてください";}
   return;
 }
 if(act==="detail")return detail(i);
 if(act==="latest"||act==="pick"){selected=act==="pick" && i!==state.matches.length-1?i:null;location.hash="home"+Room.suffix;render();window.scrollTo(0,0);return;}
 if(!admin)return;
 switch(act){
 case "selectBP":case "undoBP":await draftClick(b,idx);break;
 case "opening":editOpening(idx);break;
 case "importLocal":importLocal();break;
 case "settings":settings();break;
 case "rename":renameTournament();break;
 case "custom":setupForm("defaults");break;
 case "new":setupForm();break;
 case "upNext":editPreview();break;
 case "roster":Lineup.edit();break;
 case "editMatch":setupForm("edit");break;
 case "input":editSet(Number.isInteger(i)?i:Score.result(current()).next);break;
 case "judge":dialog("延長戦の判定",`<label>勝者<select name="winner" required><option value="">選択してください</option>${options(current().teams,current().decision)}</select></label><label>判定理由<input name="reason" value="${esc(current().reason)}" placeholder="試合時間など" required maxlength="100"></label>`,"勝者を確定",f=>commit(d=>{
 const a=d.matches[idx];if(!Score.result(a).judge)throw Error("延長戦が同点の場合のみ判定できます。");
 a.decision=Number(f.get("winner"));a.reason=f.get("reason").trim();
 if(!a.reason)throw Error("理由を入力してください。");
 }));break;
 case "delete":if(formBase.rev!==state.rev)return toast("記録が更新されました。対戦設定を開き直してください。");dialog("対戦を削除",`<p>第${idx+1}対戦　${esc(current().teams.join(" vs "))} の記録を削除します。元に戻せません。</p>`,"削除する",async()=>{
 await commit(d=>{if(idx===d.matches.length-1)d.upNext=null;d.matches.splice(idx,1);});selected=null;render();
 });break;
 case "imageExport":ResultsImage.open();break;
 }
});
function receive(d){
 // Keep saved maps and the draft history consistent across clients.
 for(const match of d.matches)for(const set of match.sets){
  set.map=normalizeMap(set.map);
  if(set.draft)set.draft=set.draft.map(normalizeMap);
 }
 if(!Number.isInteger(d.art) || !names[d.art])d.art=9;
 // Retire only the old built-in fixture. Preserve settings and custom matches.
 if(d.sample){
  d.matches=d.matches.filter(m=>m.teams.join("/")!=="RAVEN/FENRIR");
  delete d.sample;
 }
 const changedMatch=d.matches.length!==state.matches.length;
 if(selected!==null && changedMatch)selected=null;
 state=d;ready=true;render();
 if(modal.open)refreshSuggestions();
 if(modal.open && modal.dataset.detail!==undefined){
  const i=Number(modal.dataset.detail), scroll=modal.scrollTop;
  if(changedMatch || !current() || !Score.result(current()).rows[i])modal.close();
  else { detail(i);modal.scrollTop=scroll; }
 }
}
window.addEventListener("hashchange",()=>{if(!ready)return;if(modal.open)modal.close();render();window.scrollTo(0,0);});
window.addEventListener("storage",e=>{
 if(!cloud && e.key===storageKey && e.newValue)receive(JSON.parse(e.newValue));
});
if(cloud)Room.init();
else{
 try{receive(JSON.parse(localStorage.getItem(storageKey)||"null")||blank());}
 catch{ready=false;$("#content").textContent="端末のデータを読み込めませんでした。";}
}
