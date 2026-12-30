"use strict";
const restrictions={off:"制限なし",last:"直前のセットだけ禁止",all:"対戦終了まで禁止",standard:"大会式（第1〜4セットの使用分を禁止）",custom:"カスタム（セット別）"};
const reuseModes=key=>({
 off:restrictions.off,last:restrictions.last,all:restrictions.all,
 ...(key!=="maps"?{standard:restrictions.standard}:{}),custom:restrictions.custom
});
const banLabels={map:"マップ",survivor:"サバイバー",hunter:"ハンター"};
const methods={split:"分割BAN",first:"一括BAN",hunter:"ハンターBAN先行"};
const fmtRound=(i,bo)=>i===bo?"延長":"第"+(i+1)+"セット";
const formatOrder=r=>Draft.groups(Draft.order(r)).map(x=>banLabels[x.role]+x.action+" ×"+x.count).join(" → ");
const menu=(key,entries,value)=>`<select data-rule="${key}">${Object.entries(entries).map(([k,name])=>`<option value="${k}" ${String(value)===k?"selected":""}>${name}</option>`).join("")}</select>`;
function rulePanel(){
 return `<div class="editTabs">${[[0,"基本設定"],[5,"マップ"],[1,"事前BAN"],[2,"セット別"],[4,"再使用"],[3,"配点"]].map(([id,name])=>`<button type="button" data-tab="${id}">${name}</button>`).join("")}</div>
 <div id="basic"></div><div id="custom"></div>`;
}
function editor(rules){
 const form=modal.querySelector("form"), area=$("#custom"), main=$("#basic");
 const tabs=$(".editTabs");
 main.append($("#matchFields"));
 const fixed=()=>form.elements.format.value==="fixed";
 const bo=()=>Number(form.elements.bo.value);
 const pointsOnly=()=>!fixed()&&form.elements.victory.value==="points";
 const count=()=>bo()+Number(!fixed()&&!pointsOnly());
 const mapAt=i=>Draft.planned(rules,i,bo());
 const reuseLabels={global:"サバイバー",hunterGlobal:"ハンター",maps:"マップ"};
 const nameOf=i=>fixed()?"第"+(i+1)+"試合":fmtRound(i,bo());
 const plans={};
 function formatFields(){
  const single=fixed();
  const fields=form.elements;
  const target=fields.goalTeam.value!=="";
  $("#fixedOptions").hidden=!single;
  fields.victory.parentElement.hidden=single;
  $("#pointNote").hidden=!pointsOnly();
  formatOpening(form,!!mapAt(0),single);
  fields.goal.disabled=!single||!target;
  fields.goal.parentElement.hidden=!target;
  fields.sidePlan.parentElement.hidden=single;

  form.querySelector('[data-tab="2"]').textContent=single?"試合別":"セット別";
  for(const el of form.querySelectorAll("[data-team-label]")){
   const t=Number(el.dataset.teamLabel);
   el.textContent=single?(t?"ハンター（1人）":"サバイバー（4人）"):(t?"チームB":"チームA");
   fields["t"+t].placeholder=single?(t?"ハンター（省略可）":"挑戦者（省略可）"):"チーム名";
  }
 }
 const bp=()=>form.elements.bp.value==="1";
 let tab=0, role="survivor", openRow=-1, reuseKey="global";
 function refresh(){
  const enabled=bp();
  formatFields();
  $("#openingFields").hidden=!enabled||fixed()&&!!mapAt(0);
  if(!enabled&&(tab===1||tab===2||tab===4))tab=0;
  main.hidden=tab!==0;
  for(const b of tabs.children){
   b.hidden=!enabled&&["1","2","4"].includes(b.dataset.tab);
   b.setAttribute("aria-pressed",String(Number(b.dataset.tab)===tab));
  }
  area.innerHTML=[general,preban,roundList,scoring,reuseList,scheduleList][tab]();
  check();
 }
 function check(){
  const error=form.querySelector(".error");
  error.textContent="";
  try{
   Draft.validate(rules,bo(),bp(),fixed(),pointsOnly());
   if(!form.elements.goal.disabled&&!form.elements.goal.validity.valid)throw Error("基本設定で目標点を1〜99999の整数で入力してください。");
  }
  catch(e){error.textContent=e.message;}
  form.querySelector("button[type=submit]").disabled=!!error.textContent;
 }
 function hasMapBans(){
  return rules.rounds.slice(0,bo()).some(r=>r.map>0)||!fixed()&&!pointsOnly()&&rules.rounds[9].map>0;
 }
 function scheduleList(){
  return `<p class="hint">指定した回はマップBAN・PICKを省略します。指定したマップは再使用制限より優先され、同じマップでも連戦できます。未指定の回は${bp()?"通常のマップ選択を行います":"結果入力時に決められます"}。</p>
   <div class="mapPresets"><button type="button" data-schedule-copy ${mapAt(0)?"":"disabled"}>最初のマップを全てに適用</button><button type="button" data-schedule-clear>全て未指定に戻す</button></div>
   <div class="mapSchedule">${Array.from({length:count()},(_,i)=>{
    const name=mapAt(i);
    return `<label><span>${picture(name)}${nameOf(i)}</span><select data-schedule="${i}" aria-label="${nameOf(i)}のマップ"><option value="">${bp()?"当日選択":"未指定"}</option>${maps.map(v=>`<option ${v===name?"selected":""} value="${esc(v)}">${esc(v)}</option>`).join("")}</select></label>`;
   }).join("")}</div>`;
 }
 function general(){
  const planned=Array.from({length:count()},(_,i)=>mapAt(i)).filter(Boolean).length;
  return `<button type="button" data-tab="5" class="shortcut">マップの事前指定　${planned} / ${count()}${count()>bo()?"（延長を含む）":""} ${icon("right",14)}</button>`+(bp()?`<div class="ruleLine"><div><strong>マップBAN</strong><small>「セット別」で各回の枚数・オフを設定できます。</small></div>
    <label class="toggle"><input type="checkbox" data-rule="mapBan" aria-label="マップBAN" ${rules.mapBan&&hasMapBans()?"checked":""}><span></span></label></div>
   <label class="ruleLine"><strong>マップの再使用</strong>${menu("maps",reuseModes("maps"),rules.maps)}</label>
   <label class="ruleLine"><strong>サバイバーのグローバルBAN</strong>${menu("global",reuseModes("global"),rules.global)}</label>
   <label class="ruleLine"><strong>ハンターのグローバルBAN</strong>${menu("hunterGlobal",reuseModes("hunterGlobal"),rules.hunterGlobal)}</label>
   <p class="hint">「再使用」で、どのセットの使用分を禁止するか選べます。キャラはチームごとに判定します。</p>
   <button type="button" data-tab="1" class="shortcut">事前BAN　${Object.keys(banLabels).map(k=>banLabels[k]+" "+rules.blocked[k].length).join(" ／ ")} ${icon("right",14)}</button>
   <button type="button" data-tab="2" class="shortcut">セットごとのBAN数と順番 ${icon("right",14)}</button>
   <button type="button" data-tab="4" class="shortcut">再使用の制限をセットごとに設定 ${icon("right",14)}</button>`:
   '<p>結果のみ入力ではBAN・PICKの制限は適用されません。</p>')+
   `<button type="button" data-tab="3" class="shortcut">配点　${esc(Score.label(rules))} ${icon("right",14)}</button>`;
 }
 function preban(){
  const names=rules.blocked[role];
  return `<p class="hint">全キャラ・マップから複数選択できます。両チームとも初戦から延長まで使用不可です。グローバルBANや通常のBAN枠とは別に適用されます。</p>
   <div class="ruleTypes">${Object.keys(banLabels).map(k=>`<button type="button" data-role="${k}" aria-pressed="${k===role}">${banLabels[k]} ${rules.blocked[k].length}</button>`).join("")}</div>
   <div class="filterRow"><input type="search" placeholder="名前で検索" aria-label="名前で検索"><button type="button" class="text" data-clear>${banLabels[role]}を全解除</button></div>
   <div id="banned"></div>
   <div class="pool ${role}">${Catalog[role].slice().reverse().map(c=>`<button type="button" data-ban="${esc(c.name)}" aria-pressed="${names.includes(c.name)}">${picture(c.name)}<span>${esc(c.name)}</span></button>`).join("")}</div>`;
 }
 function selectedList(){
  if(tab!==1)return;
  const names=rules.blocked[role];
  $("#banned").innerHTML=names.length?names.map(n=>`<button type="button" data-remove="${esc(n)}" aria-label="${esc(n)}の事前BANを解除">${esc(n)}　×</button>`).join(""):"選択なし";
  area.querySelector("[data-role='"+role+"']").textContent=banLabels[role]+" "+names.length;
  for(const b of area.querySelectorAll("[data-ban]"))b.setAttribute("aria-pressed",String(names.includes(b.dataset.ban)));
 }
 function reuseList(){
  const key=reuseKey, isMap=key==="maps";
  const label=isMap?"マップの再使用":reuseLabels[key]+"のグローバルBAN";
  const items=Array.from({length:count()-1},(_,j)=>j+1);
  return `<div class="ruleTypes">${Object.entries(reuseLabels).map(([k,text])=>`<button type="button" data-reuse="${k}" aria-pressed="${key===k}">${text}</button>`).join("")}</div>
   <label class="ruleLine"><strong>適用ルール</strong>${menu(key,reuseModes(key),rules[key])}</label>
   <p class="hint">${isMap?"選んだセットで使用したマップ":"選んだセットで自チームが使用したキャラ"}を、その行のセットで使用禁止にします。選択を変えるとカスタムに切り替わります。事前BANは常に有効です。</p>
   <div class="reuseHead"><span>適用先</span><span>禁止する使用分（複数選択可）</span></div>
   ${items.map(i=>{
    const selected=Draft.sources(rules,key,i,bo());
    const name=nameOf(i);
    return `<section class="reuseRow" data-target="${i}">
     <strong>${name}</strong>
     <div class="reuseChoices">${Array.from({length:i},(_,j)=>`<button type="button" data-source="${j}" aria-pressed="${selected.includes(j)}" aria-label="${label}・${name}で第${j+1}セットの使用分を禁止">第${j+1}</button>`).join("")}</div>
     <div class="reuseQuick"><button type="button" data-fill="off">なし</button>${i>1?'<button type="button" data-fill="last">直前</button>':""}<button type="button" data-fill="all">すべて</button></div>
    </section>`;
   }).join("")}
   <label class="ruleLine"><strong>まとめて解除</strong><select data-cutoff><option value="">開始セットを選択</option>${items.map(i=>`<option value="${i}">${i===bo()?"延長のみ":nameOf(i)+"以降"}をオフ</option>`).join("")}</select></label>
   <small class="hint">${count()===bo()?"":"「以降」には延長戦も含みます。"}解除後も各行で個別に変更できます。</small>`;
 }
 function changeSources(i,values){
  Draft.customize(rules,reuseKey,bo());
  rules.reuse[reuseKey][i===bo()?9:i]=values;
 }
 function roundList(){
  const banSelect=(r,key,i)=>{
   if(key==="map"&&mapAt(i))return '<small title="'+esc(mapAt(i))+'">指定済</small>';
   const max=Catalog[key].length-(key==="survivor"?4:1);
   const values=Array.from({length:max+1},(_,v)=>key==="map"?(v?v+"枚":"オフ"):v);
   return `<select data-count="${key}" aria-label="${nameOf(i)} ${banLabels[key]}BAN数">${options(values,key==="map"?Draft.mapBans(rules,i,bo()):r[key])}</select>`;
  };
  return `<p class="hint">${fixed()?"各試合のBAN数と順番を選べます。マップPICK後は固定陣営でキャラ選択に進みます。":"マップBANはセットごとに枚数を選べます。マップ指定済みの回はマップBAN・PICKを省略します。キャラのBAN数は前後半それぞれに適用されます。"}</p>
   <div class="mapPresets"><strong>マップBAN</strong><button type="button" data-map-plan="standard">大会式に戻す</button><button type="button" data-map-plan="off">全てオフ</button></div>
   <div class="roundGrid captions"><span>対象</span><span>マップ</span><span>サバイバー</span><span>ハンター</span><span>手順</span></div>
   ${Array.from({length:count()},(_,i)=>{
     const r=Draft.round(rules,i,bo());
     return `<div class="roundBlock" data-round="${i}"><div class="roundGrid"><strong>${i===bo()?"延長":"第"+(i+1)}</strong>
     ${banSelect(r,"map",i)}${banSelect(r,"survivor",i)}${banSelect(r,"hunter",i)}
     <button type="button" class="text" data-expand aria-expanded="${openRow===i}">${openRow===i?"閉じる":"順番"}</button></div>
     ${openRow===i?sequence(r):`<small>${r.custom?"手動調整":methods[r.method]}　${formatOrder(r)}</small>`}</div>`;
   }).join("")}
   <button type="button" class="text" data-copy>${fixed()?"第1試合のBAN数と順番を全試合にコピー":"第1セットのBAN数と順番を全セットにコピー"}</button>`;
 }
 function sequence(r){
  const seq=Draft.order(r);
  return `<div class="sequence"><label>順番のひな形${menu("method",r.custom?{custom:"手動調整",...methods}:methods,r.custom?"custom":r.method)}</label>
   <small>上下で一手ずつ移動します。キャラのBAN数を変えると、ひな形の順に戻ります。</small>
   ${[...seq].map((v,j)=>{
    const label=banLabels[Draft.groups(v)[0].role]+" "+Draft.groups(v)[0].action;
    return `<div class="moveRow"><span>${j+1}</span><strong class="${v.toUpperCase()===v?"c0":"c1"}">${label}</strong>
     ${[-1,1].map(dir=>{
       const target=j+dir, swapped=[...seq];
       [swapped[j],swapped[target]]=[swapped[target],swapped[j]];
       const invalid=!seq[target]||seq[target]===v||!Draft.validOrder(swapped.join(""),r);
       return `<button type="button" data-move="${j}" data-dir="${dir}" aria-label="${j+1}手目を${dir<0?"上":"下"}へ" ${invalid?"disabled":""}>${dir<0?"↑":"↓"}</button>`;
     }).join("")}</div>`;
   }).join("")}</div>`;
 }
 function scoring(){
  const choices=[["5","大会式","0・1・2・3・5"],["4","人数式","0・1・2・3・4"],["split","陣営別","それぞれ自由に配点"],
   ["chairs","吊り数のみ","ハンターの吊った回数"],["eliminations","脱落人数のみ","脱落させた人数"],["direct","直接入力","両陣営の点数を指定"]];
  const {goalTeam,goal}=form.elements;
  const condition=goalTeam.value===""?"合計得点で勝負":(goalTeam.value==="1"?"ハンター":"サバイバー")+"が全"+bo()+"試合で"+(goal.valueAsNumber||"未設定")+"点以上なら勝ち、未達なら相手の勝ち";
  const picker=(fixed()?'<p class="hint">勝利条件　'+condition+'（基本設定で変更）</p>':'')+'<h4>得点の決め方</h4><div class="ruleTypes scoringModes">'+choices.map(([id,title,hint])=>
   `<button type="button" data-score="${id}">${title}<small>${hint}</small></button>`).join("")+'</div>';
  if(rules.scoring==="direct")return picker+'<p>'+(fixed()?'1試合ごとに':'前半・後半ごとに')+'サバイバーとハンターの得点を管理画面で入力します。各陣営 0〜999 点。映像から得点は登録しません。</p>';
  if(rules.scoring==="chairs")return picker+`<p>同じ人を2回吊ったら2回と数えます。管理画面で各ハンターの合計回数を入力します。脱出人数からの自動登録は行いません。</p>
    <label class="ruleLine"><strong>吊り1回あたりの点数</strong><input type="number" inputmode="numeric" data-chair required min="1" max="99" value="${Number.isInteger(rules.chairValue)?rules.chairValue:""}"></label>
    <p class="scoreExample" id="chairExample"></p>`;
  const fields=(key,title)=>`<h4>${title}</h4><div class="scoreFields">${rules[key].map((n,i)=>`<label>${i}人<input type="number" inputmode="numeric" required min="0" max="999" step="1" aria-label="${title} ${i}人" data-scale="${key}" data-pt="${i}" value="${Number.isFinite(n)?n:""}"></label>`).join("")}</div>`;
  const split=!!rules.hunterPoints;
  return picker+(split?(rules.scoring==="eliminations"?'<p>サバイバーは常に0点です。脱落した人数に応じてハンターだけに加点します。</p>':fields("points","サバイバーの脱出人数"))+fields("hunterPoints","ハンターが脱落させた人数"):
   fields("points","共通配点（脱出人数・脱落人数）"))+'<h4>脱出人数ごとの得点</h4><div id="scaleTable"></div>';
 }
 function preview(){
  if(tab===1)selectedList();
  if(tab===3){
   if($("#scaleTable"))$("#scaleTable").innerHTML=scoreTable(rules);
   if($("#chairExample"))$("#chairExample").textContent=Number.isInteger(rules.chairValue)&&rules.chairValue>0&&rules.chairValue<=99?
    "例　5回吊ると、ハンター "+5*rules.chairValue+" 点 ／ サバイバー 0 点":"";
   const selected=rules.scoring||(rules.points.join()==="0,1,2,3,4"?"4":rules.points.join()==="0,1,2,3,5"?"5":"");
   for(const b of area.querySelectorAll("[data-score]"))b.setAttribute("aria-pressed",String(selected===b.dataset.score));
  }
 }
 function redraw(){refresh();preview();}
 form.addEventListener("keydown",e=>{
  if(e.target.type==="search"&&e.key==="Enter"&&!e.isComposing)e.preventDefault();
 });
 form.addEventListener("input",e=>{
  const el=e.target;
  if(el.type==="search"){
   const q=el.value.trim().toLowerCase();
   for(const b of area.querySelectorAll("[data-ban]"))b.hidden=!b.dataset.ban.toLowerCase().includes(q);
  }
  if(el.hasAttribute("data-pt")||el.hasAttribute("data-chair")){
   if(el.hasAttribute("data-chair"))rules.chairValue=el.valueAsNumber;
   else rules[el.dataset.scale][Number(el.dataset.pt)]=el.valueAsNumber;
   check();preview();
  }
  if(el.name==="goal")check();
 });
 form.addEventListener("change",e=>{
  const el=e.target,key=el.dataset.rule;
  if(el.hasAttribute("data-schedule")){
   const i=Number(el.dataset.schedule);
   rules.schedule??={};
   rules.schedule[i===bo()?9:i]=el.value;
   redraw();
   area.querySelector('[data-schedule="'+i+'"]').focus({preventScroll:true});
   return;
  }
  if(el.name==="victory"){
   form.elements.bo.innerHTML=lengthOptions(false,pointsOnly()||bo()%2?bo():3,pointsOnly());
   redraw();return;
  }
  if(el.name==="format"){
   const previous=fixed()?"bo":"fixed";
   plans[previous]={n:bo(),maps:rules.maps,global:rules.global,hunterGlobal:rules.hunterGlobal};
   const plan=plans[el.value];
   const n=plan?.n??(fixed()||pointsOnly()||bo()%2?bo():3);
   form.elements.bo.innerHTML=lengthOptions(fixed(),n,pointsOnly());
   rules.maps=plan?.maps??(fixed()?"off":"all");
   rules.global=plan?.global??(fixed()?"off":"standard");
   rules.hunterGlobal=plan?.hunterGlobal??rules.global;
   if(fixed()&&["chairs","eliminations"].includes(rules.scoring)&&!form.elements.goalTeam.value)form.elements.goalTeam.value="1";
   openRow=-1;redraw();return;
  }
  if(el.name==="goalTeam"){formatFields();check();return;}
  if(el.name==="bo"||el.name==="bp"){openRow=-1;redraw();return;}
  if(el.hasAttribute("data-cutoff")){
   if(el.value){
    const start=Number(el.value);
    Draft.customize(rules,reuseKey,bo());
    for(let i=start===bo()?9:start;i<=9;i++)rules.reuse[reuseKey][i]=[];
   }
   redraw();return;
  }
  if(Object.hasOwn(reuseLabels,key)){
   reuseKey=key;
   if(el.value==="custom"){
    Draft.customize(rules,key,bo());tab=4;modal.scrollTop=0;
   }else rules[key]=el.value;
   redraw();return;
  }
  if(el.hasAttribute("data-count")||key==="method"){
   const i=Number(el.closest("[data-round]").dataset.round);
   const r=Draft.round(rules,i,bo());
   if(el.dataset.count==="map"&&!rules.mapBan){
    for(const item of rules.rounds)item.map=0;
    rules.mapBan=true;
   }
   if(key==="method")r.method=el.value;
   else r[el.dataset.count]=Number(el.value);
   if(el.dataset.count!=="map")delete r.custom;
   redraw();return;
  }
  if(key==="mapBan"){
   rules.mapBan=el.checked;
   if(el.checked&&!hasMapBans())rules.rounds[0].map=1;
   check();
  }
 });
 form.addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(!b||b.disabled)return;
  const data=b.dataset;
  if("tab" in data){tab=+data.tab;redraw();modal.scrollTop=0;return;}
  if(data.reuse){reuseKey=data.reuse;redraw();return;}
  if("scheduleClear" in data||"scheduleCopy" in data){
   const map=mapAt(0);
   rules.schedule={};
   if("scheduleCopy" in data)for(let i=0;i<count();i++)rules.schedule[i===bo()?9:i]=map;
   redraw();return;
  }
  if(data.mapPlan){
   rules.mapBan=data.mapPlan==="standard";
   if(rules.mapBan){
    const defaults=Draft.base();
    rules.rounds.forEach((item,j)=>item.map=defaults.rounds[j].map);
   }
   redraw();return;
  }
  if("source" in data||data.fill){
   const i=Number(b.closest("[data-target]").dataset.target);
   const before=Draft.sources(rules,reuseKey,i,bo());
   const selected=Array.from({length:i},(_,j)=>j).filter(j=>
    data.fill ? data.fill==="all"||data.fill==="last"&&j===i-1 : before.includes(j)!==(j===Number(data.source)));
   const field="source" in data?"source":"fill";
   changeSources(i,selected);
   redraw();
   area.querySelector(`[data-target="${i}"] [data-${field}="${data[field]}"]`).focus({preventScroll:true});
   return;
  }
  if(data.role){role=data.role;redraw();return;}
  if("ban" in data||"clear" in data||"remove" in data){
   const arr=rules.blocked[role],pos=arr.indexOf(data.ban??data.remove);
   if("clear" in data)arr.length=0;
   else if(pos>=0)arr.splice(pos,1);else if(data.ban)arr.push(data.ban);
   preview();check();return;
  }
  if("expand" in data){
   const i=Number(b.closest("[data-round]").dataset.round);
   openRow=openRow===i?-1:i;
   redraw();
   if(openRow>=0)area.querySelector('[data-round="'+i+'"]').scrollIntoView({block:"start"});
  }else if("move" in data){
   const r=Draft.round(rules,openRow,bo()),seq=[...Draft.order(r)],j=+data.move,k=j+Number(data.dir);
   [seq[j],seq[k]]=[seq[k],seq[j]];
   r.custom=seq.join("");
   redraw();
  }else if("copy" in data){
   for(let i=1;i<count();i++)rules.rounds[i===bo()?9:i]=structuredClone(rules.rounds[0]);
   redraw();
  }else if("score" in data){
   const mode=data.score;
   if(b.getAttribute("aria-pressed")==="true"&&!["4","5"].includes(mode))return;
   if(fixed()&&["chairs","eliminations"].includes(mode)&&!form.elements.goalTeam.value)form.elements.goalTeam.value="1";
   const sv=rules.points.map((v,i)=>Number.isInteger(v)&&v>=0&&v<=999?v:Score.points[i]);
   const hu=rules.hunterPoints?.map((v,i)=>Number.isInteger(v)&&v>=0&&v<=999?v:sv[i])||sv;
   clearScoring();
   if(mode==="4"||mode==="5")rules.points=[0,1,2,3,Number(mode)];
   else{
    rules.scoring=mode;
    rules.points=sv;
    if(mode==="chairs")rules.chairValue=1;
    if(mode==="split")rules.hunterPoints=[...hu];
    if(mode==="eliminations"){rules.points=[0,0,0,0,0];rules.hunterPoints=[0,1,2,3,4];}
   }
   redraw();
  }
  else if("resetRules" in data){
   clearScoring();
   delete rules.schedule;
   Object.assign(rules,Draft.base(),{hunterGlobal:"standard"});
   openRow=-1;redraw();
  }
 });
 function clearScoring(){
  delete rules.scoring;delete rules.chairValue;delete rules.hunterPoints;
 }
 redraw();
}
function lengthOptions(fixed,n,pointsOnly=false){
 return (fixed||pointsOnly?[1,2,3,4,5,6,7,8,9]:[1,3,5,7,9]).map(v=>`<option value="${v}" ${v===n?"selected":""}>${fixed?"全"+v+"試合":pointsOnly?"全"+v+"セット":"BO"+v+"（"+(v+1)/2+"勝先取）"}</option>`).join("");
}
function setupForm(mode="new"){
 const edit=mode==="edit", defaults=mode==="defaults";
 const m=current(), idx=selected??state.matches.length-1;
 const locked=edit&&m.sets.some(s=>s.halves.some(n=>n>=0)||s.draft?.length||s.details?.some(Boolean)&&!s.autoSeats);
 const preset=edit?m:state.preset;
 const fixed=!!preset?.fixed;
 const bo=preset?.bo??(!Score.cumulative(m)&&m?.bo||3), bp=edit?!!m.bp:preset?.bp??true;
 const config=structuredClone(preset?.rules||Draft.base());
 if(config.hunterGlobal==null){
  config.hunterGlobal=config.global;
  if(config.reuse?.global)config.reuse.hunterGlobal=structuredClone(config.reuse.global);
 }
 const names=state.matches.flatMap(x=>x.teams);
 const fields=`<div id="matchFields">
  <label>対戦形式<select name="format" ${locked?"disabled":""}>
   <option value="bo">通常戦（前後半で陣営交代）</option><option value="fixed" ${fixed?"selected":""}>固定戦（4人 vs ハンター1人）</option>
  </select></label>
  <label ${fixed?"hidden":""}>勝敗の決め方<select name="victory" ${locked?"disabled":""}>
   <option value="sets">セット先取（BO）</option><option value="points" ${preset?.pointsOnly?"selected":""}>全セットの合計ポイントのみ</option>
  </select></label>
  <p class="hint" id="pointNote" ${preset?.pointsOnly?"":"hidden"}>全セットの前半・後半を行い、合計点の多いチームが勝利します。同点は引き分けで、延長戦はありません。</p>
  <div id="fixedOptions" ${fixed?"":"hidden"}>
   <p class="hint">全試合で左の4人がサバイバー、右の1人がハンターです。1試合ごとに得点を加算し、最後まで全試合を行います。名簿の先頭4人とハンターを初戦に登録し、次の試合にも引き継ぎます。</p>
   <div class="pair"><label>勝利条件<select name="goalTeam" ${locked?"disabled":""}>
    <option value="">合計得点で勝負</option><option value="1" ${preset?.goalTeam===1?"selected":""}>ハンターが目標達成</option><option value="0" ${preset?.goalTeam===0?"selected":""}>サバイバーが目標達成</option>
   </select></label><label ${preset?.goal?"":"hidden"}>目標点<input name="goal" type="number" inputmode="numeric" min="1" max="99999" required value="${Number(preset?.goal)||10}" ${locked?"disabled":""}></label></div>
   <p class="hint">合計得点が同じなら引き分けです。目標点を設定すると、指定の陣営が目標以上なら勝ち、届かなければ相手の勝ちです。</p>
  </div>
  ${defaults?"<p>今後作成する対戦の初期設定です。登録済みの対戦には影響しません。</p>":`
   <div class="pair">${[0,1].map(t=>`<label class="c${t}"><span data-team-label="${t}">${fixed?(t?"ハンター（1人）":"サバイバー（4人）"):"チーム"+(t?"B":"A")}</span><input name="t${t}" list="teams" value="${edit?team(m,t):esc(state.upNext?.[t])}" maxlength="22" placeholder="チーム名"></label>`).join("")}</div>
   ${list("teams",names)}
   ${Lineup.fields(edit?m.teams:state.upNext||[])}
   <label>開催日<input type="date" name="date" value="${edit?esc(m.date):date()}"></label>`}
  <div class="pair"><label>試合数<select name="bo" ${locked?"disabled":""}>${lengthOptions(fixed,bo,preset?.pointsOnly)}</select></label>
  <label>試合の進行<select name="bp" ${locked?"disabled":""}><option value="1" ${bp?"selected":""}>BAN・PICKあり</option><option value="0" ${bp?"":"selected"}>結果のみ入力</option></select></label></div>
  ${locked?"":openingFields(["チームA","チームB"],edit?Draft.opening(m,0):preset?.opening??0,edit?m.sets[0]?.sidePlan:preset?.sidePlan)}</div>`;
 dialog(defaults?"カスタム設定":edit?"対戦設定":"新しい対戦",
  (locked?"":rulePanel())+fields+
  (locked?"<p>試合開始後はチーム名・名簿・日付を変更できます。</p>":`<div class="restore"><button type="button" class="text" data-reset-rules>BAN・PICKと配点を大会式に戻す</button></div>`)+
  (edit?button("delete","この対戦を削除","danger"):""),
  defaults?"初期設定を保存":edit?"変更を保存":"対戦を作成",async f=>{
   const data=locked?{}:{bo:+f.get("bo"),bp:f.get("bp")==="1",rules:structuredClone(config)};
   if(!locked){
    data.fixed=f.get("format")==="fixed";
    data.goalTeam=data.fixed&&f.get("goalTeam")!==""?Number(f.get("goalTeam")):null;
    data.goal=data.goalTeam===null?null:Number(f.get("goal"));
    if(data.goalTeam!==null&&(!Number.isInteger(data.goal)||data.goal<1||data.goal>99999))throw Error("目標点を1〜99999の整数で指定してください。");
    data.pointsOnly=!data.fixed&&f.get("victory")==="points";
    Draft.validate(config,data.bo,data.bp,data.fixed,data.pointsOnly);
   }
   if(!defaults){
    data.teams=[f.get("t0").trim(),f.get("t1").trim()];
    if(data.fixed){
     data.teams[0]||="挑戦者";
     data.teams[1]||=f.get("roster1").split(/[\n、,，]/)[0].trim().slice(0,22)||"ハンター";
    }
    data.date=f.get("date");
    if(data.teams.includes("")||data.teams[0]===data.teams[1]||!data.date){
     if(!locked)modal.querySelector('[data-tab="0"]').click();
     throw Error("異なるチーム名と開催日を入力してください。");
    }
   }
   await commit(d=>{
    if(defaults){
     if(data.bp)[data.opening,data.sidePlan]=openingValues(f);
     d.preset=data;return;
    }
    Lineup.save(d,data.teams,f);
    if(edit){
     const a=d.matches[idx];
     if(!locked&&a.sets[0].autoSeats){delete a.sets[0].details;delete a.sets[0].autoSeats;}
     if(!locked && data.bo!==a.bo)a.sets=Array.from({length:data.bo},(_,i)=>a.sets[i]||Score.emptySet());
     Object.assign(a,data);
    }else{
     d.matches.push({...data,sets:Array.from({length:data.bo},()=>Score.emptySet())});
     d.upNext=null;
    }
    const match=edit?d.matches[idx]:d.matches.at(-1);
    if(!locked)match.sets.forEach((s,i)=>{s.map=Draft.planned(config,i,data.bo);s.first=0;delete s.sidePlan;});
    if(!locked&&data.bp)Draft.configure(match,0,...openingValues(f));
    if(!locked&&data.fixed){Lineup.prepare(d,match,0);match.sets[0].autoSeats=true;}
   },defaults?"次の対戦の初期設定を保存しました":"保存しました");
   if(!edit&&!defaults){selected=null;location.hash="home"+Room.suffix;render();}
  });
 if(!locked){editor(config);bindOpening(["チームA","チームB"]);}
 if(!defaults)Lineup.bind("t",edit);
}
function scoreTable(cfg,fixed=false){
 if(Score.manual(cfg))return "<p>"+(cfg.scoring==="chairs"?"ハンターのみ加点。吊り1回につき "+esc(cfg.chairValue)+" 点。同じ人を複数回吊った場合も回数に含めます。サバイバーは0点です。":(fixed?"1試合ごとに":"前半・後半ごとに")+"運営が両陣営の得点を直接入力します。")+"</p>";
 const show=v=>Number.isFinite(v)?v:"–";
 return `<table>${[["脱出人数","0人","1人","2人","3人","4人"],["サバイバー",...cfg.points.map(show)],["ハンター",...(cfg.hunterPoints||cfg.points).map(show).reverse()]].map(row=>"<tr>"+row.map(v=>"<td>"+esc(v)+"</td>").join("")+"</tr>").join("")}</table>`;
}
function rules(){
 const m=current(), target=m||state.preset||{bo:3,bp:true};
 const cfg=target.rules||Draft.base();
 return heading("大会ルール",admin?button("custom","初期設定","outline"):"")+`
 <section class="panel rules"><div class="ruleCaption">${m?team(m,0)+" vs "+team(m,1):"次の対戦の初期設定"}　${Score.format(target)}
 ${admin&&m?button("editMatch","対戦設定","text"):""}</div>
 ${target.fixed?`<h3>陣営固定・全${target.bo}試合</h3>
 <p>サバイバー　${m?team(m,0):"左の4人"}　／　ハンター　${m?team(m,1):"右の1人"}</p>
 <p>${Score.goalLabel(target)}。全試合終了時に${target.goal?"指定陣営が目標点以上なら勝利、未達なら相手の勝利です。":"合計得点が多い陣営の勝利です。同点は引き分けです。"}陣営交代と延長戦はありません。</p>
 <h3>1試合の配点</h3>${scoreTable(cfg,true)}`:`<h3>前後半の配点</h3>
 <p>前後半で陣営を交代し、合計得点の高いチームがセットを獲得します。同点なら引き分けです。</p>
 ${scoreTable(cfg)}
 <h3>対戦の勝敗</h3>${target.pointsOnly?"<p>全セットの前後半を実施し、合計点のみで判定します。同点は引き分けです。</p>":`<p>BO${target.bo}は${(target.bo+1)/2}セット先取です。規定セット終了時は勝利セット数、合計得点の順で比較します。どちらも同じ場合は延長戦の前後半を行い、それでも同点なら運営が勝者を決定します。</p>`}`}
 ${Array.from({length:target.bo+Number(!Score.cumulative(target))},(_,i)=>Draft.planned(cfg,i,target.bo)).some(Boolean)?`<h3>マップ予定</h3><p>${Array.from({length:target.bo+Number(!Score.cumulative(target))},(_,i)=>setName(target,i)+"　"+esc(Draft.planned(cfg,i,target.bo)||"未指定")).join("<br>")}</p>`:""}
 ${target.bp?draftRules(cfg,target.bo,target):"<h3>結果のみ入力</h3><p>BAN・PICKの制限はありません。</p>"}</section>`;
}
