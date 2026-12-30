"use strict";
// Only validated decisions and the number of escapes can enter a match.
// The capture, OCR references, account names and thumbnails stay on this PC.
const CastSync=(()=>{
 function count(rows){
  if(rows?.length!==5||rows.slice(1).some(x=>!["脱出","行方不明"].includes(x[0])))return null;
  return rows.slice(1).filter(x=>x[0]==="脱出").length;
 }
 // Ownership is local to the scanning tab. Never revise a manual pick or
 // a value that has since been changed by the operator.
 function revise(m,i,k,{picks,named,map},owned){
  const s=m.sets[i],players=s?.details?.[k]?.players;
  if(!players||!owned||!named||map&&s.map&&map!==s.map)return false;
  const replacements=new Map();
  players.forEach(({char},j)=>{
   const name=picks[j];
   if(!char||owned[j]!==char||!name||!named[j]||name===char||picks.includes(char))return;
   const role=j===4?"hunter":"survivor";
   if(players.some(p=>p.char===name)||!Catalog[role].some(c=>c.name===name))return;
   if((s.details[k][j===4?"banH":"banS"]||"").split("、").includes(name))return;
   replacements.set(char,name);
  });
  if(!replacements.size||new Set(replacements.values()).size!==replacements.size)return false;
  if(m.bp){
   const {entries}=Draft.read(m,i),trial=structuredClone(m);
   const start=entries.findIndex(x=>x.k===k&&x.action==="PICK"&&replacements.has(x.value));
   if(start<0)return false;
   trial.sets[i].draft.length=start;
   try{
    for(const e of entries.slice(start))Draft.apply(trial,i,e.action==="PICK"&&replacements.has(e.value)?replacements.get(e.value):e.value);
   }catch{return false;}
   s.draft=trial.sets[i].draft;
  }
  for(const p of players)if(replacements.has(p.char))p.char=replacements.get(p.char);
  return true;
 }
 function plan(m,i,k,reading,escapes=null,owned){
  const r=Score.result(m);
  if(r.next!==i||i<0||k!==Number(m.sets[i]?.halves[0]>=0))throw Error("対戦が進みました。次の映像を待っています。");
  const s=m.sets[i]??=Score.emptySet(Draft.planned(m.rules,i,m.bo));
  let changed=revise(m,i,k,reading,owned),reason="";
  const {map,picks,bans}=reading;
  if(m.bp){
   // Consume only the contiguous valid prefix. Never skip a choice or replace an operator's entry.
   for(;;){
    const a=Draft.read(m,i),n=a.next;
    if(!n)break;
    if(n.role==="side"){reason="管理画面で前半の陣営を選択";break;}
    if(n.role==="map"&&n.action==="BAN"){reason="管理画面でマップBANを選択";break;}
    if(map&&a.map&&map!==a.map){reason="映像と登録マップが異なります";break;}
    const j=Number(n.role==="hunter");
    const done=a.entries.filter(x=>x.k===k&&x.role===n.role&&x.action===n.action).map(x=>x.value);
    const row=n.action==="BAN"?bans[j]:j?[picks[4]]:picks.slice(0,4);
    // Survivor slots can change seats. Match already recorded characters by name.
    const available=row.filter(name=>!done.includes(name));
    const value=n.role==="map"?map:n.action==="BAN"?row[done.length]:
     done.every(name=>row.includes(name))?available[0]:row[done.length];
    if(!value){reason=(n.role==="map"?"マップ":j?"ハンター":"サバイバー")+" "+n.action+" 待ち";break;}
    if(a.blocked.has(value)||!Catalog[n.role].some(c=>c.name===value)){
     reason=value+" は選択不可。管理画面で確認してください";break;
    }
    Draft.apply(m,i,value);
    changed=true;
   }
  }else{
   if(!s.map&&map){s.map=map;changed=true;}
   const d=s.details?.[k]||{time:"",banH:"",banS:"",players:Array.from({length:5},()=>({char:"",out:"",name:""}))};
   for(let j=0;j<5;j++){
    const v=picks[j];
    if(v&&!d.players[j].char&&!d.players.some(p=>p.char===v)){
     d.players[j].char=v;changed=true;
    }
   }
   for(const [j,key] of ["banS","banH"].entries()){
    const row=bans[j].slice(0,bans[j].findIndex(v=>!v)<0?bans[j].length:bans[j].findIndex(v=>!v));
    const prev=d[key]?d[key].split("、"):[];
    if(row.length>prev.length&&prev.every((name,i)=>name===row[i])){d[key]=row.join("、");changed=true;}
   }
   if(changed){s.details??=[null,null];s.details[k]=d;}
  }
  if(escapes!==null&&Score.manual(m.rules)){
   // Escapes contain no evidence of repeat chairs or manually awarded points.
   reason="管理画面で"+(m.rules.scoring==="chairs"?"吊り数":"得点")+"の入力待ち";
  }else if(Number.isInteger(escapes)&&escapes>=0&&escapes<=4){
   const outs=s.details?.[k]?.players.map(x=>x.out)||[];
   if(outs.filter(x=>x==="脱出").length>escapes||outs.filter(x=>x==="脱落").length>4-escapes)reason="個人結果と不一致";
   if(reason){
    if(!s.readScore){s.readScore={k,escapes};changed=true;}
    reason="仮集計 "+escapes+"人脱出 ・ "+reason;
   }else{
    s.halves[k]=escapes;
    delete s.readScore;
    Score.result(m);
    changed=true;
   }
  }
  if(changed)delete s.autoSeats;
  return {changed,reason,scored:s.halves[k]>=0};
 }
 return {plan,count};
})();
if(typeof module!=="undefined")module.exports=CastSync;
