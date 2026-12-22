"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = i => String(i).padStart(2,"0");
const date = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format(new Date());
const names = [null,"物語の迷宮","夏の蓮池","春のピクニック","ハロウィン","水晶宮","午後の窓辺","星の渦","南の島","占い師と梟"];
const maps = ["赤の教会","聖心病院","月の河公園","軍需工場","湖景村","永眠町","中華街","レオの思い出","不帰の森","黄金の石窟","ホワイトサンド精神病院","クレイバーグ競馬場"];
const sides = ["前半","後半"];
const tabs = {home:"スコアボード", history:"対戦履歴",stats:"選手成績",rules:"大会ルール"};
const modal = $("#modal"), config = window.manorConfig;
const cloud = !!(config.firebase.databaseURL || config.organizerUid);
const viewOnly = new URLSearchParams(location.search).has("view");
const storageKey = "manorCup.v1:"+location.pathname;
const blank = () => ({title:"荘園カスタム杯",art:9,matches:[],rev:0,updated:0});
let state = blank(), selected = null, admin = !cloud && !viewOnly, service, online = false, ready = !cloud;
let page = "home", toastTimer, formRev, busy = false;
const current = () => state.matches[selected ?? state.matches.length-1];
const team = (m,t) => esc(m.teams[t]);
const setName = (m,i) => i === m.bo ? "延長戦" : "SET "+pad(i+1);
const artUrl = i => "./art/"+i+".jpg";
const button = (action,text,cls="",attrs="") => `<button type="button" class="${cls}" data-act="${action}" ${attrs}>${text}</button>`;
const heading = (title,sub,action="") => `<div class="heading"><h2>${title}</h2><span class="en">${sub}</span><i></i>${action}</div>`;
const chip = s => `<span class="chip ${["進行中","延長戦","判定待ち"].includes(s)?"live":s==="終了"?"final":""}">${esc(s)}</span>`;
const tag = (t,n) => `<span class="c${t}">${n}</span>`;
const options = (arr,val) => arr.map((x,i)=>`<option value="${i}" ${val===i?"selected":""}>${esc(x)}</option>`).join("");
const list = (id,arr) => `<datalist id="${id}">${[...new Set(arr.filter(Boolean))].map(x=>`<option value="${esc(x)}"></option>`).join("")}</datalist>`;
function toast(t) {
 clearTimeout(toastTimer);
 $("#notice").textContent=t;
 toastTimer=setTimeout(()=>$("#notice").textContent="",3800);
}
function render(){
 page = Object.hasOwn(tabs,location.hash.slice(1).split("~")[0]) ? location.hash.slice(1).split("~")[0] : "home";
 const m = current();
 $(".brand").href="#home"+Room.suffix;
 document.title = state.title+" | 荘園記録室";
 $("#nav").innerHTML = Object.entries(tabs).map(([k,v])=>`<a href="#${k}${esc(Room.suffix)}" ${page===k?'aria-current="page"':""}>${v}</a>`).join("");
 $("#actions").innerHTML = `<span class="roomNote">${esc(Room.label)}</span>`+(viewOnly?'<span class="chip">観戦専用</span>':button("share",icon("share",16)+" 共有","outline"))+
   (viewOnly?"":button(admin?"settings":"login",icon("gear",21),"plain",'aria-label="運営設定" title="運営設定"'));
 const hero = $("#hero");
 hero.dataset.art = state.art;
 hero.style.setProperty("--art","url("+artUrl(state.art)+")");
 hero.innerHTML = `<div class="wrap intro"><div class="kicker en">IDENTITY V &nbsp; CUSTOM MATCH</div><h1>${esc(state.title)}</h1>
 <div class="meta">${m ? `${icon("date",16)}${esc(m.date.replaceAll("-","."))}<b></b>${icon("swords",17)}BO${m.bo}<b></b>${icon("cup",17)}第${(selected ?? state.matches.length-1)+1}対戦`:"第五人格　コミュニティ大会"}</div></div>`;
 $("#content").innerHTML = page==="rules" ? rules() : page==="stats" ? stats() : page==="history" ? historyPage() : m ? board(m) :
   `<section class="panel empty lobby"><div class="en lobbyLabel">${admin?"MATCH SETUP":"WAITING FOR MATCH"}</div><h2>${admin?"最初の対戦を登録":"対戦の準備中です"}</h2>${admin ? `<p>両チームの名前と対戦形式を決めて、試合を始めましょう。</p>${newButton()}`:"運営が対戦を登録すると自動で表示されます。"}</section>`;
 $("#foot").innerHTML = `<span>第五人格 非公式コミュニティ大会　<a href="https://wiki.biligame.com/dwrg/首页" rel="noreferrer" target="_blank">画像出典　BWIKI 夜莺小姐档案馆 ↗</a></span><span>${cloud ? (online?"接続中・自動更新":"未接続・再接続中"):viewOnly?"観戦専用":"運営用・このブラウザに保存"}${state.updated?"　最終更新 "+new Date(state.updated).toLocaleTimeString("ja-JP"):""}</span>`;
}
const newButton = () => button("new",icon("plus")+"対戦を作成","gold");
function board(m) {
 const r = Score.result(m);
 const side = t => `<div class="team c${t}"><div><div class="en">TEAM ${t?"B":"A"}</div><strong>${team(m,t)}</strong></div></div>`;
 const mainAction = admin && (!m.bp||r.judge||r.done) ? r.judge && !r.done ? button("judge","勝者を判定","gold") : r.done ? newButton() : button("input",icon("pencil",16)+"結果を入力","gold") : "";
 const winner = r.done ? `<div class="verdict">${icon("cup")} ${team(m,r.winner)} の勝利　${r.reason} ${r.judge ? esc(m.reason) : ""} ${admin && r.judge?button("judge","変更","text"):""}</div>`:"";
 return `${selected!==null ? '<div class="past">履歴を表示中　'+button("latest","最新の対戦に戻る","text")+'</div>':""}
 <section class="scoreboard">
 ${side(0)}
 <div class="center">${chip(r.status)}<div class="score" aria-label="勝利セット数"><span>${r.wins[0]}</span><i>:</i><span>${r.wins[1]}</span></div>
 <div class="total">${tag(0,r.total[0])} <small>合計得点</small> ${tag(1,r.total[1])}</div></div>
 ${side(1)}
 </section>${winner}
 ${m.bp && r.next>=0 ? draftBoard(m,r.next):""}
 ${heading("セット別結果","SET RESULTS",mainAction)}
 <div class="cards">${r.rows.map((row,i)=>{
  const s = m.sets[i] || Score.emptySet(), mapImage=Catalog.map.find(c=>c.name===s.map);
  const has = row.halves.some(Boolean);
  const scores = [0,1].map(t=>`<div class="breakdown"><strong class="c${t}">${team(m,t)}</strong>${row.halves.map((h,k)=>`<span title="${s.first===k ? t===0?"サバイバー":"ハンター" : t===1?"サバイバー":"ハンター"}">${h?h[t]:"–"}</span>`).join("")}<b class="${row.pts[t]>row.pts[1-t]?"best":""}">${has?row.pts[t]:"–"}</b></div>`).join("");
  return `<button class="setcard ${row.status==="進行中"?"active":""}" data-act="detail" data-i="${i}">
  <div class="scene" style="${mapImage?`background-image:url(${mapImage.src})`:""}"><div class="en">${setName(m,i)}</div>${chip(row.status)}<h3>${esc(s.map||"マップ未定")}</h3></div>
  <div class="lines"><div class="breakdown labels"><span>チーム</span><span>前半</span><span>後半</span><span>合計</span></div>${scores}</div>
  <div class="linkrow">${!m.bp && !has && admin && row.status!=="実施なし"?"マップ・結果を設定":"試合詳細"}${icon("right",14)}</div></button>`;
 }).join("")}</div>
 ${admin?`<div class="bottom">${button("editMatch",icon("pencil",15)+"対戦設定","text")}${!r.done?newButton():""}</div>`:""}`;
}
function historyPage(){
 return heading("対戦履歴","MATCH HISTORY",admin?newButton():"") + (state.matches.map((m,i)=>{
 const r=Score.result(m);
 return `<button class="panel record" data-act="pick" data-i="${i}"><span>${esc(m.date)}　BO${m.bo}</span>${chip(r.status)}
 <strong>${tag(0,team(m,0))}　${r.wins.join(" : ")}　${tag(1,team(m,1))}</strong>
 <span>合計 ${r.total.join(" : ")}　${r.done?team(m,r.winner)+" 勝利":""}</span>${icon("right")}</button>`;
 }).reverse().join("")||"<p>まだ対戦がありません。</p>");
}
function stats(){
 const all = new Map();
 for (const m of state.matches) for (const s of m.sets) s.halves.forEach((n,k)=>{
   if(n<0)return;
   s.details?.[k]?.players?.forEach((p,j)=>{
    if(!p.name)return;
    const side = Number(s.first!==k), name=m.teams[j===4?1-side:side], id=JSON.stringify([name,p.name]);
    const a=all.get(id)||{name,player:p.name,s:0,e:0,d:0,h:0,c:0};
    if(j===4){a.h++;a.c+=4-n;}else{a.s++;a.e+=Number(p.out==="脱出");a.d+=Number(p.out==="脱落");}
    all.set(id,a);
   });
 });
 return heading("選手成績","PLAYER STATS")+`<div class="panel scroll"><table><thead><tr>${["チーム","選手","サバイバー戦","脱出","脱落","ハンター戦","捕獲"].map(v=>"<th>"+v+"</th>").join("")}</tr></thead><tbody>${[...all.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(a=>"<tr>"+Object.values(a).map(v=>"<td>"+esc(v)+"</td>").join("")+"</tr>").join("")}</tbody></table></div><p>全対戦をチーム名と選手名で集計します。個人の脱出・脱落は入力済みの記録のみです。</p>`;
}
function rules(){
 return heading("大会ルール","RULES")+`<section class="panel rules"><h3>前後半の配点</h3>
 <p>前半と後半で陣営を交代します。2試合の合計得点が多いチームがそのセットを獲得し、同点なら引き分けです。</p>
 <table>${[["脱出人数","0人","1人","2人","3人","4人"],["サバイバー",...Score.points],["ハンター",...Score.points.slice().reverse()]].map(row=>"<tr>"+row.map(v=>"<td>"+v+"</td>").join("")+"</tr>").join("")}</table>
 <h3>対戦の勝敗</h3><p>BO3は2セット、BO5は3セット先取で終了します。規定セットが終了したら、勝利セット数、合計得点の順に比較します。</p>
 <h3>延長戦</h3><p>両方が同じ場合は延長戦を前後半で行います。延長戦も同点の場合は、試合時間などをもとに運営が勝者を決定します。</p>${draftRules()}</section>`;
}
function dialog(title,body,save="",fn){
 if (modal.open) modal.close();
 delete modal.dataset.detail;
 formRev = state.rev;
 modal.innerHTML = `<form><div class="title"><h2 id="dialog-title">${title}</h2>${button("close",icon("close",22),"plain",'aria-label="閉じる"')}</div>
 <div class="body">${body}</div><div class="error" role="alert"></div>
 ${save?`<div class="buttons">${button("close","キャンセル","outline")}<button class="gold" type="submit">${save}</button></div>`:""}</form>`;
 modal.querySelector("form").onsubmit = async e=>{
  e.preventDefault();
  if(!fn || busy)return;
  busy=true;
  const btn=modal.querySelector('[type=submit]');
  btn.disabled=true;
  try { await fn(new FormData(e.target)); modal.close(); }
  catch(err) { $(".error").textContent=err.message; }
  finally{ busy=false; btn.disabled=false; }
 };
 modal.showModal();
}
async function commit(change,msg="保存しました"){
 if(!admin || !ready) throw Error("運営権限を確認してください。");
 if(state.rev!==formRev)throw Error("他の画面で更新されました。開き直してください。");
 const d=structuredClone(state);
 change(d);
 d.rev++;
 d.updated=Date.now();
 if(cloud) {
   if(!online)throw Error("ネットワークに接続してから保存してください。");
   await service.write(d,formRev);
 } else {
   const saved=JSON.parse(localStorage.getItem(storageKey)||"null");
   if((saved?.rev||0)!==formRev)throw Error("他の画面で更新されました。再読み込みしてください。");
   localStorage.setItem(storageKey,JSON.stringify(d));
 }
 state=d;
 render();
 if(!cloud)Room.push(state);
 toast(msg);
}
function settings(){
 dialog("大会設定",`<label>大会名<input name="title" maxlength="36" value="${esc(state.title)}" required></label>
 <h4>背景イラスト</h4><div class="gallery">${[9,7,4,1,2,3,5,6,8].map(i=>`<label><input type="radio" name="art" value="${i}" ${state.art===i?"checked":""}><img src="${artUrl(i)}" alt="${names[i]}" loading="lazy"><span>${names[i]}</span></label>`).join("")}</div>
 <div class="tools">${newButton()}${current()?button("editMatch","対戦設定","outline"):""}${button("export","記録を保存（JSON）","outline")}${cloud?button("logout","ログアウト","outline"):""}</div>
 <p>${cloud?"結果と選手名は公開されます。":"データはこのブラウザだけに保存されます。"}</p>`,"設定を保存",f=>commit(d=>{
 d.title=f.get("title").trim(); d.art=Number(f.get("art"));
 if(!d.title)throw Error("大会名を入力してください。");
 }));
}
function matchForm(edit=false){
 const m=current(), idx=selected??state.matches.length-1;
 const all=state.matches.flatMap(x=>x.teams);
 const teams=edit ? m.teams : null;
 const bo=m?.bo||3;
 dialog(edit?"対戦設定":"新しい対戦",`

 <div class="pair">${[0,1].map(t=>`<label class="c${t}">チーム${t?"B":"A"}<input name="t${t}" list="teams" value="${esc(teams?.[t])}" maxlength="22" required placeholder="チーム名"></label>`).join("")}
 <label>開催日<input type="date" name="date" value="${edit?m.date:date()}" required></label>
 <label>形式<select name="bo">${[1,3,5,7,9].map(v=>`<option value="${v}" ${v===bo?"selected":""}>BO${v}（${(v+1)/2}勝先取）</option>`).join("")}</select></label></div>
 ${list("teams",all)}
 ${!edit?'<label>試合の進行<select name="bp"><option value="1">大会式 BAN・PICK</option><option value="0">結果のみ入力</option></select></label>':""}
 <p>大会式ではチームAが最初のマップをPICKし、チームBがBANと陣営選択を行います。チーム名はこの対戦だけに反映されます。</p>
 ${edit?button("delete","この対戦を削除","danger"):""}`,edit?"変更を保存":"対戦を作成",async f=>{
 const data={teams:[f.get("t0").trim(),f.get("t1").trim()],date:f.get("date"),bo:Number(f.get("bo"))};
 if(data.teams.includes("")||data.teams[0]===data.teams[1])throw Error("異なるチーム名を入力してください。");
 await commit(d=>{
 if(edit){
  const a=d.matches[idx];
  if(data.bo!==a.bo){
   if(a.sets.some(s=>s.halves.some(n=>n>=0)||s.details||s.draft?.length))throw Error("記録開始後のBO変更はできません。新しい対戦を作成してください。");
   a.sets=Array.from({length:data.bo},(_,i)=>a.sets[i]||Score.emptySet());
  }
  Object.assign(a,data);
 }else{

  d.matches.push({...data,bp:f.get("bp")==="1",sets:Array.from({length:data.bo},()=>Score.emptySet())});
 }
 });
 if(!edit){selected=null;location.hash="home"+Room.suffix;render();}
 });
}
function detail(i){
 const m=current(), s=m.sets[i]||Score.emptySet(), r=Score.result(m), row=r.rows[i];
 const section = sides.map((side,k)=>{
   const d=s.details?.[k], t=Number(s.first!==k), n=s.halves[k];
   return `<section class="half"><h3>${side}　${n===-1?"未入力":n+"人脱出　"+row.halves[k].join(" : ")}</h3>
   <p>サバイバー　${tag(t,team(m,t))}　／　ハンター　${tag(1-t,team(m,1-t))}</p>
   ${d?`<div class="scroll"><table><tr><th>陣営</th><th>選手</th><th>キャラ</th><th>結果</th></tr>${d.players.map((p,j)=>`<tr><td>${j===4?"ハンター":"サバイバー"}</td><td>${esc(p.name)||"–"}</td><td>${esc(p.char)||"–"}</td><td>${j===4 && n>=0?4-n+"捕獲":esc(p.out)||"–"}</td></tr>`).join("")}</table></div>
   <p>サバイバーBAN　${esc(d.banS)||"–"}<br>ハンターBAN　${esc(d.banH)||"–"}<br>試合時間　${esc(d.time)||"–"}</p>`:""}</section>`;
 }).join("");
 dialog(setName(m,i)+"　"+esc(s.map||"マップ未定"),(m.bp?pastDraft(m,i):"")+section+(admin&&(!m.bp||s.halves[0]>=0)&&row.status!=="実施なし"?button("input",icon("pencil")+"記録を編集","gold",'data-i="'+i+'"'):""));
 modal.dataset.detail=i;
}
function editSet(i){
 const m=current(), idx=selected??state.matches.length-1, s=m.sets[i]||Score.emptySet();
 const locked=m.bp && (i>Score.result(m).next && Score.result(m).next>=0 || !s.halves.some(n=>n>=0) && Draft.read(m,i).next);
 if(locked)return toast("先にBAN・PICKを完了してください。");
 const pending=m.bp && (s.halves[0]<0 || !!Draft.read(m,i).next);
 const known=state.matches.flatMap(x=>x.sets.flatMap(y=>(y.details||[]).flatMap(d=>d?.players||[])));
 const halves = sides.map((side,k)=>{
 if(pending && k===1)return '<p>後半の結果は後半のBAN・PICKが終わると入力できます。</p>';
 const d=s.details?.[k];
 const player = j=>{
   const p=d?.players[j],key=k+"-"+j;
   return `<div class="player ${p?.char&&imageFor(p.char)?"withIcon":""}"><input name="p${key}" aria-label="選手名" value="${esc(p?.name)}" maxlength="28" list="players" placeholder="選手名">${picture(p?.char,"tiny")}<input ${m.bp?"readonly":""} name="c${key}" aria-label="キャラ名" value="${esc(p?.char)}" maxlength="28" placeholder="キャラ名" list="chars">
   ${j===4?"<span>ハンター</span>":`<select aria-label="個人の結果" data-out="${k}" name="o${key}">${options(["未記録","脱出","脱落"],["","脱出","脱落"].indexOf(p?.out||""))}</select>`}</div>`;
 };
 return `<section class="half"><h3>${side}<small id="role${k}"></small></h3>
 <div class="escape">脱出人数<div class="choices">${[0,1,2,3,4,-1].map(n=>`<label><input type="radio" name="n${k}" value="${n}" ${s.halves[k]===n?"checked":""}><span>${n===-1?"未入力":n}</span></label>`).join("")}</div></div>
 <div class="preview" id="pt${k}"></div>
 <details><summary>選手・キャラ・個人結果・BAN・時間</summary>
 <h4>サバイバー</h4>${[0,1,2,3].map(player).join("")}<h4>ハンター</h4>${player(4)}
 <div class="pair"><label>サバイバーBAN<input ${m.bp?"readonly":""} name="bs${k}" maxlength="140" value="${esc(d?.banS)}" placeholder="読点で区切る"></label>
 <label>ハンターBAN<input ${m.bp?"readonly":""} name="bh${k}" maxlength="140" value="${esc(d?.banH)}"></label></div>
 <label>試合時間<input name="time${k}" maxlength="16" placeholder="04:32" value="${esc(d?.time)}"></label>
 </details></section>`;
 }).join("");
 dialog(setName(m,i)+"　結果入力",`
 <div class="pair"><label>マップ<input ${m.bp?"readonly":""} name="map" maxlength="32" list="maps" value="${esc(s.map)}" placeholder="選択または入力"></label>
 <label>前半のサバイバー<select ${m.bp?"disabled":""} name="first">${options(m.teams,s.first)}</select></label></div>
 ${list("maps",maps)}${list("players",known.map(p=>p.name))}${list("chars",known.map(p=>p.char))}
 ${halves}<p>個人結果を4人分選ぶと脱出人数に反映します。前半だけでも保存できます。</p>`,cloud?"保存して公開":"結果を保存",f=>commit(d=>{
 const a=d.matches[idx], first=m.bp?s.first:Number(f.get("first")), counts=[+f.get("n0"),pending?-1:+f.get("n1")];
 if(m.bp && ((counts[0]<0 && Draft.read(m,i).entries.some(x=>x.k===1)) || (counts[1]<0 && a.sets.slice(i+1).some(z=>z.draft?.length))))
   throw Error("後のBAN・PICKが始まっています。先にその選択を戻してください。");
 const details=[0,1].map(k=>{
   if(k===1 && pending)return s.details?.[1]||null;
   const players=[0,1,2,3,4].map(j=>{
    const key=k+"-"+j;
    return {name:f.get("p"+key).trim(),char:f.get("c"+key).trim(),out:["","脱出","脱落"][+f.get("o"+key)]};
   });
   const n=counts[k], how=x=>players.filter(p=>p.out===x).length;
   if((n<0 && players.some(p=>p.out)) || (n>=0 && (how("脱出")>n || how("脱落")>4-n)))
    throw Error(sides[k]+"の脱出人数と個人結果が一致しません。個人結果の欄を確認してください。");
   const entry={players,banS:f.get("bs"+k).trim(),banH:f.get("bh"+k).trim(),time:f.get("time"+k).trim()};
   return players.some(p=>p.name||p.char||p.out)||entry.banS||entry.banH||entry.time ? entry : null;
 });
 a.sets[i]={...s,first,map:f.get("map").trim(),halves:counts,details};
 if(first!==s.first || String(counts)!==String(s.halves)){delete a.decision;delete a.reason;}
 const r=Score.result(a);
 if(!r.extra && a.sets.length>a.bo){
   if(a.sets[a.bo].details?.some(Boolean)||a.sets[a.bo].draft?.length)throw Error("先に延長戦の選手記録を取り消してください。");
   a.sets.length=a.bo;
 }
 }));
 const form=modal.querySelector("form");
 function preview(e){
   const k=e?.target.dataset.out;
   if(k!==undefined){
    const values=[...form.querySelectorAll('[data-out="'+k+'"]')].map(v=>+v.value);
    if(values.every(Boolean))form.elements["n"+k].value=String(values.filter(v=>v===1).length);
   }
   const first=+form.elements.first.value, halves=[+form.elements.n0.value,pending?-1:+form.elements.n1.value];
   for(const k of [0,1]){
    if(k===1&&pending)continue;
    const t=Number(first!==k), pts=Score.half({first,halves},k);
    $("#role"+k).innerHTML="サバイバー　"+tag(t,team(m,t))+"　／　ハンター　"+tag(1-t,team(m,1-t));
    $("#pt"+k).innerHTML=pts?tag(0,team(m,0)+"　"+pts[0])+"　:　"+tag(1,pts[1]+"　"+team(m,1)):"";
   }
 }
 form.onchange=preview; preview();
}
function share(){
 const field=(view,label)=>`<label>${label}<div class="linkField"><input readonly id="url${Number(view)}" value="${esc(Room.link(view))}">${button("copy","コピー","outline",'data-i="'+Number(view)+'"')}</div></label>`;
 dialog("運営・観戦リンク",`
 ${field(false,"運営用リンク")}
 <p>この端末のブラウザで開いてください。ほかの端末からこのリンクを開いても、保存した試合の編集権限は移りません。</p>
 <hr>
 ${cloud||Room.live?`${field(true,"観戦用リンク ・ 閲覧専用")}
 <p><span class="roomNote">${esc(Room.label)}</span>　${cloud?"":"配信中はこのタブを開いたままにしてください。"}リンクを知る人は全対戦の記録を閲覧できます。</p>
 <div class="tools"><a class="outline" href="${esc(Room.link(true))}" target="_blank" rel="noopener noreferrer">観戦画面を開く</a>${!cloud?button("endRoom","配信を終了","outline"):""}</div>`:
 `<h3>観戦用リンク</h3><p>発行すると、リンクを知る人に全対戦の結果、選手名、BAN・PICKをライブ配信します。PeerJSを利用して端末同士をつなぎます。運営のタブは開いたままにしてください。</p>${button("broadcast",icon("eye")+" 観戦リンクを発行","gold")}`}
 `);
}
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-act]");
 if(!b||busy)return;
 const act=b.dataset.act, i=Number(b.dataset.i), idx=selected??state.matches.length-1;
 if(act==="close")return modal.close();
 if(act==="share")return share();
 if(act==="copy"){
   $("#url"+i).select();
   try{await navigator.clipboard.writeText($("#url"+i).value);b.textContent="コピーしました";}catch{b.textContent="選択したURLをコピーしてください";}
   return;
 }
 if(act==="detail")return detail(i);
 if(act==="latest"||act==="pick"){selected=act==="pick" && i!==state.matches.length-1?i:null;location.hash="home"+Room.suffix;render();window.scrollTo(0,0);return;}
 if(act==="login" && service && !viewOnly) return dialog("運営ログイン",'<label>メールアドレス<input type="email" name="email" required autocomplete="username"></label><label>パスワード<input type="password" name="password" autocomplete="current-password" required></label>',"ログイン",f=>service.login(f.get("email"),f.get("password")));
 if(!admin)return;
 switch(act){
 case "selectBP":case "undoBP":await draftClick(b,idx);break;
 case "broadcast":await Room.start();share();render();break;
 case "endRoom":Room.stop();share();render();break;
 case "settings":settings();break;
 case "new":matchForm();break;
 case "editMatch":matchForm(true);break;
 case "logout":await service.logout();modal.close();break;
 case "input":editSet(Number.isInteger(i)?i:Score.result(current()).next);break;
 case "judge":dialog("延長戦の判定",`<label>勝者<select name="winner" required><option value="">選択してください</option>${options(current().teams,current().decision)}</select></label><label>判定理由<input name="reason" value="${esc(current().reason)}" placeholder="試合時間など" required maxlength="100"></label>`,"勝者を確定",f=>commit(d=>{
 const a=d.matches[idx];if(!Score.result(a).judge)throw Error("延長戦が同点の場合のみ判定できます。");
 a.decision=Number(f.get("winner"));a.reason=f.get("reason").trim();
 if(!a.reason)throw Error("理由を入力してください。");
 }));break;
 case "delete":dialog("対戦を削除",`<p>第${idx+1}対戦　${esc(current().teams.join(" vs "))} の記録を削除します。元に戻せません。</p>`,"削除する",async()=>{
 await commit(d=>{d.matches.splice(idx,1);});selected=null;render();
 });break;
 case "export":{
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"}));
 a.download="manor-"+date()+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);break;
 }
 }
});
function receive(d){
 if(!Number.isInteger(d.art) || !names[d.art])d.art=9;
 // Retire only the old built-in fixture. Preserve settings and custom matches.
 if(d.sample){
  d.matches=d.matches.filter(m=>m.teams.join("/")!=="RAVEN/FENRIR");
  delete d.sample;
 }
 const changedMatch=d.matches.length!==state.matches.length;
 if(selected!==null && changedMatch)selected=null;
 state=d;ready=true;render();
 if(modal.open && modal.dataset.detail!==undefined){
  const i=Number(modal.dataset.detail), scroll=modal.scrollTop;
  if(changedMatch || !current() || !Score.result(current()).rows[i])modal.close();
  else { detail(i);modal.scrollTop=scroll; }
 }
}
window.addEventListener("hashchange",()=>{if(modal.open)modal.close();render();window.scrollTo(0,0);});
window.addEventListener("storage",e=>{
 if(!cloud && !Room.watching && e.key===storageKey && e.newValue){receive(JSON.parse(e.newValue));Room.push(state);}
});
function fail(){
 ready=false;
 $("#content").innerHTML='<div class="panel empty">データを読み込めませんでした。接続と保存設定を確認してください。<p><a href="">再読み込み</a></p></div>';
}
async function connect(){
 if(!cloud){
   Room.init();
   if(Room.watching)return receive(blank());
   const local=localStorage.getItem(storageKey);
   return receive(local?JSON.parse(local):blank());
 }
 if(!config.organizerUid || !config.firebase.databaseURL)throw Error("設定が不完全です");
 const base="https://www.gstatic.com/firebasejs/13.5.1/firebase-";
 const [app,db,auth]=await Promise.all(["app","database","auth"].map(x=>import(base+x+".js")));
 const firebase=app.initializeApp(config.firebase), database=db.getDatabase(firebase);
 const ref=db.ref(database,"board");
 const identity=viewOnly?null:auth.getAuth(firebase);
 if(identity){
   await auth.setPersistence(identity,auth.browserSessionPersistence);
   auth.onAuthStateChanged(identity,user=>{admin=user?.uid===config.organizerUid;if(ready)render();});
 }
 service={
  async login(email,password){
   try{
    const {user}=await auth.signInWithEmailAndPassword(identity,email,password);
    if(user.uid!==config.organizerUid){await auth.signOut(identity);throw Error();}
   }catch{throw Error("ログインできません。運営アカウントと設定を確認してください。");}
  },
  logout:()=>auth.signOut(identity),
  async write(d,rev){
    let result;
    try{
     result=await db.runTransaction(ref,old=>(old?.rev??0)===rev?{rev:d.rev,payload:JSON.stringify(d)}:undefined,{applyLocally:false});
    }catch{throw Error("保存に失敗しました。接続とデータベースの権限を確認してください。");}
    if(!result.committed)throw Error("対戦が更新されました。画面を開き直してください。");
  }
 };
 db.onValue(db.ref(database,".info/connected"),s=>{online=s.val()===true;if(ready)render();});
 db.onValue(ref,s=>{
  try{receive(s.exists()?JSON.parse(s.val().payload):blank());}catch{fail();}
 },fail);
}
connect().catch(fail);
