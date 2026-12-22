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
 return `<div class="bpLog">${a.entries.map(x=>`<span>${x.k===-1?"マップ":sides[x.k]}　${tag(x.actor,team(m,x.actor))}　${x.action}　${x.role==="side"?"前半 "+team(m,x.value)+" がサバイバー":picture(x.value)+esc(x.value)}</span>`).join("")}</div>`;
}
function draftBoard(m,i){
 const a=Draft.read(m,i),n=a.next;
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
  if(n.role==="side")choices=`<div class="pickSide">${[0,1].map(t=>button("selectBP",team(m,t)+" が前半サバイバー","outline",'data-value="'+t+'"')).join("")}</div>`;
  else choices=`<div class="pool ${n.role}">${Catalog[n.role].map(c=>{
   const why=a.blocked.get(c.name);
   return `<button type="button" data-act="selectBP" data-value="${esc(c.name)}" ${why?"disabled":""}>${picture(c.name)}<span>${esc(c.name)}</span>${why?"<b>"+why+"</b>":""}</button>`;
  }).join("")}</div>`;
 }
 const isChar=!!a.map&&a.first!==undefined;
 return `${heading("試合進行","BAN & PICK",admin&&step>0?button("undoBP","一手戻す","outline"):"")}
 <section class="panel draft">
 <div class="draftTop"><div class="en">${setName(m,i)} ・ ${sides[a.k]}</div>
 <h3>${turn} ${esc(title)} ${n?.count>1?n.num+" / "+n.count:""}</h3><span>${step} / ${num}</span></div>
 <div class="progress"><i style="width:${step/num*100}%"></i></div>
 <div class="mapRow">${mapBans.length?`<span>マップ BAN　${mapBans.map(esc).join(" ・ ")}</span>`:""}
 ${a.map?`<span>${picture(a.map)} PICK　${esc(a.map)}</span>`:""}${isChar?`<span>サバイバー　${tag(a.k?1-a.first:a.first,team(m,a.k?1-a.first:a.first))}　／　ハンター　${tag(a.k?a.first:1-a.first,team(m,a.k?a.first:1-a.first))}</span>`:""}</div>
 ${isChar?`<div class="slots">${row("survivor","BAN",4)}${row("survivor","PICK",4)}${row("hunter","BAN",i===m.bo?2:Math.min(i,2))}${row("hunter","PICK",1)}</div>`:""}
 ${choices}
 ${!n&&admin?button("input",icon("pencil")+" "+sides[a.k]+"の結果を入力","gold"):""}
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
 formRev=state.rev;busy=true;
 try{
  await commit(d=>Draft.apply(d.matches[idx],i,value,b.dataset.act==="undoBP"),"");
  const pool=$(".pool");
  if(pool && pool.classList.contains(frame.next?.role))pool.scrollTop=scroll||0;
  if($(".draft") && anchor<0) $(".draft").scrollIntoView({block:"start"});
 }catch(err){toast(err.message);}finally{busy=false;}
}
function draftRules(){
 return `<h3>大会式 BAN・PICK</h3>
 <p>先にマップを選ぶのはチームAです。もう一方がマップBANと前半の陣営を決め、セットごとに権利を交代します。第1セットは2枚、第2・第3は1枚、それ以降と延長では0枚をBANします。前後半は同じマップです。使用済みマップは再選択できません。BO9で9枚を使い切った場合のみ延長で解放します。</p>
 <p>各ハーフはサバイバー2人BAN → ハンターBAN → サバイバー2人PICK → 1人BAN → 1人PICK → 1人BAN → 1人PICK → ハンターPICKの順です。ハンターBANは第1セットで0人、第2で1人、第3以降と延長は2人です。</p>
 <p>第1〜第4セットで自チームが使ったキャラは、その後の自チームのPICKと相手からのBANの対象外です。大会ごとの新キャラ制限や時間制限は設けていません。<a href="${wikiBase}BP规则" target="_blank" rel="noopener noreferrer">参照した大会ルール ↗</a></p>`;
}
