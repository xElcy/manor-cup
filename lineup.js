"use strict";
const Lineup=(()=>{
 const names=(data,team)=>data.rosters?.find(r=>r.team===team)?.names||[];
 function fields(teams=[],open=false){
  return `<details class="rosterForm" ${open?"open":""}><summary>チーム名簿</summary>
  <p>1行に1人ずつ入力します。控えも含め、全員がどちらの陣営でも出場できます。同じチーム名の次戦にも使えます。</p>
  <div class="pair">${[0,1].map(i=>`<label><b class="c${i}" data-club="${i}">${esc(teams[i]||("チーム"+(i?"B":"A")))}</b>
   <textarea name="roster${i}" rows="6" placeholder="選手名を改行で区切る">${esc(names(state,teams[i]).join("\n"))}</textarea></label>`).join("")}</div></details>`;
 }
 function bind(prefix,editing=false){
  const form=modal.querySelector("form");
  for(const i of [0,1]){
   const team=form.elements[prefix+i],area=form.elements["roster"+i];
   let last=area.value;
   team.addEventListener("input",()=>{
    const name=team.value.trim();
    form.querySelector('[data-club="'+i+'"]').textContent=name||("チーム"+(i?"B":"A"));
    if(area.value===last){
     const saved=names(formBase,name);
     area.value=last=editing&&name&&!saved.length?area.defaultValue:saved.join("\n");
    }
   });
  }
 }
 function save(data,teams,f){
  teams.forEach((team,i)=>{
   if(f.get("format")==="fixed"&&!f.get("t"+i).trim()&&!f.get("roster"+i).trim())return;
   const row=f.get("roster"+i).split(/[\n、,，]/).map(v=>v.trim()).filter(Boolean);
   if(row.some(v=>v.length>28)||row.length>40)throw Error("選手名は28文字以内、名簿は各チーム40人以内で入力してください。");
   if(new Set(row).size!==row.length)throw Error(team+" の名簿に同名の選手がいます。区別できる表示名にしてください。");
   if(names(data,team).join("\n")===row.join("\n"))return;
   data.rosters=(data.rosters||[]).filter(r=>r.team!==team);
   if(row.length)data.rosters.push({team,names:row});
  });
 }
 function edit(){
  const teams=current().teams;
  dialog("チーム名簿",fields(teams,true),"名簿を保存",f=>commit(d=>save(d,teams,f)));
 }
 // Seed a new game with the same five seats, never with the previous picks.
 function prepare(data,m,i){
  const set=m.sets[i];
  if(!m.fixed||!set||set.details?.[0]||set.halves[0]>=0)return;
  const previous=m.sets[i-1]?.details?.[0]?.players;
  const sv=names(data,m.teams[0]),hunter=names(data,m.teams[1]);
  const players=Array.from({length:5},(_,j)=>({
   name:previous?.[j]?.name??(j===4?hunter[0]||m.teams[1]:sv[j]||""),char:"",out:""
  }));
  set.details=[{players,time:"",banS:"",banH:""},null];
 }
 function panel(m,i){
  const s=m.sets[i],a=m.bp?Draft.read(m,i):null;
  const k=a?.k??Number(s?.halves[0]>=0),first=a?a.first:s?.first??0;
  const players=s?.details?.[k]?.players||[];
  if(!admin&&!players.some(p=>p.name))return "";
  const sv=first^k;
  const slots=Array.from({length:5},(_,j)=>{
   const t=j===4?1-sv:sv,p=players[j],name=p?.name||"";
   const label=p?.char||(j===4?"ハンター":"鯖 "+(j+1));
   const roster=names(state,m.teams[t]);
   const options=[...new Set([...roster,name].filter(Boolean))];
   return `<label class="seat c${t}"><span>${picture(p?.char)}${esc(label)}</span>
   ${admin?`<select aria-label="${team(m,t)} ${esc(label)}の担当" data-seat="${j}" ${options.length?"":"disabled"}>
    <option value="">${roster.length?"未選択":"名簿未登録"}</option>
    ${options.map(v=>`<option value="${esc(v)}" ${v===name?"selected":""}>${esc(v)}</option>`).join("")}</select>`:esc(name||"―")}</label>`;
  }).join("");
  return `<section class="seatPanel"><div class="seatHead"><strong>出場選手</strong>
   ${first==null?"陣営決定後に担当を選べます":`${m.fixed?setName(m,i):sides[k]}　${tag(sv,team(m,sv))} サバイバー　／　${tag(1-sv,team(m,1-sv))} ハンター`}
   ${admin?button("roster","名簿を編集","outline"):""}</div>
   ${first==null?"":`<div class="seatGrid">${slots}</div>`}</section>`;
 }
 function assign(m,i,j,name){
  if(i<0||Score.result(m).next!==i||![0,1,2,3,4].includes(j))throw Error("試合の進行を確認してください。");
  const s=m.sets[i]??=Score.emptySet(),k=Number(s.halves[0]>=0);
  if(m.bp&&Draft.read(m,i).first==null)throw Error("先に陣営を決めてください。");
  delete s.autoSeats;
  s.details??=[null,null];
  const d=s.details[k]??={time:"",banS:"",banH:"",players:Array.from({length:5},()=>({name:"",char:"",out:""}))};
  // Moving a starter swaps the names only. Picks and result slots stay in place.
  const other=j<4&&name&&d.players.slice(0,4).find((p,n)=>j!==n&&p.name===name);
  if(other)other.name=d.players[j].name;
  d.players[j].name=name;
 }
 document.addEventListener("change",async e=>{
  const el=e.target;
  if(!admin||!el.matches("select[data-seat]"))return;
  if(busy){render();return;}
  const idx=selected??state.matches.length-1,i=Score.result(current()).next,j=Number(el.dataset.seat);
  const name=el.value,scroll=$(".pool")?.scrollTop;
  formBase=state;busy=true;
  try{
   await commit(d=>assign(d.matches[idx],i,j,name),"出場選手を更新しました");
  }catch(err){render();toast(err.message);}
  finally{busy=false;if($(".pool"))$(".pool").scrollTop=scroll||0;}
 });
 return {names,fields,bind,save,edit,panel,prepare};
})();
