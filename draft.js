"use strict";
// Each decision is one element in an ordered, undoable log.
const Draft = (() => {
  // Lowercase means BAN, uppercase means PICK. Each character is one decision.
  const base=()=>({
    points:[0,1,2,3,5], mapBan:true, maps:"all", global:"standard",
    blocked:{map:[],survivor:[],hunter:[]},
    rounds:Array.from({length:10},(_,i)=>({
      map:[2,1,1][i]||0, survivor:4, hunter:Math.min(i,2), method:"split"
    }))
  });
  const defaults=base();
  const round=(rules,i,bo)=>rules.rounds[i===bo?9:i];
  function order(r){
    if(r.custom)return r.custom;
    const s="s".repeat(r.survivor),h="h".repeat(r.hunter);
    if(r.method==="hunter")return h+s+"SSSSH";
    if(r.method==="first")return s+h+"SSSSH";
    const extra=Math.min(2,Math.max(0,s.length-1));
    return s.slice(0,s.length-extra)+h+"SS"+(extra===2?"s":"")+"S"+(extra?"s":"")+"SH";
  }
  const kinds={s:"survivor",h:"hunter",S:"survivor",H:"hunter"};
  function groups(seq){
    return seq.match(/(.)\1*/g).map(chunk=>({
      role:kinds[chunk[0]], action:chunk[0]===chunk[0].toUpperCase()?"PICK":"BAN", count:chunk.length
    }));
  }
  function validOrder(seq,r){
    return [...seq].sort().join("")==="HSSSS"+"h".repeat(r.hunter)+"s".repeat(r.survivor)
      && seq.lastIndexOf("s")<seq.lastIndexOf("S") && seq.lastIndexOf("h")<seq.lastIndexOf("H");
  }
  function prior(mode,i){
    if(mode==="off")return [];
    if(mode==="last")return i?[i-1]:[];
    return Array.from({length:mode==="standard"?Math.min(i,4):i},(_,j)=>j);
  }
  function previousMaps(rules,i,bo){
    return rules.maps==="all" && i===9 && i===bo?[]:prior(rules.maps,i);
  }
  function validate(rules,bo,bp=true){
    const uint=v=>Number.isSafeInteger(v)&&v>=0;
    if(rules.points.length!==5 || rules.points.some(v=>!uint(v)||v>999))throw Error("配点は0〜999の整数で入力してください。");
    if(!bp)return;
    const available=role=>Catalog[role].length-rules.blocked[role].length;
    for(let i=0;i<=bo;i++){
      const name=i===bo?"延長戦":"第"+(i+1)+"セット";
      const r=round(rules,i,bo);
      const prev=prior(rules.global,i).length;
      for(const [key,label,picks,used] of [
        ["map","マップ",1,previousMaps(rules,i,bo).length],
        ["survivor","サバイバー",4,4*prev],["hunter","ハンター",1,prev]
      ]){
        const count=key==="map"&&!rules.mapBan?0:r[key];
        if(!uint(count))throw Error(name+"の"+label+"のBAN数は0以上の整数で入力してください。");
        const left=available(key)-used-count;
        if(left<picks)throw Error(name+"で"+label+"が"+(picks-left)+"つ不足します。事前BAN・BAN数・再使用制限を見直してください。");
      }
      if(!validOrder(order(r),r))throw Error(name+"のBANは同じ陣営の最後のPICKより前に置いてください。");
    }
  }
  const stage = (role, action, count, actor, k=-1) =>
    Array.from({length:count},(_,idx)=>({role,action,actor,k,num:idx+1,count}));
  function read(m,i) {
    const s=m.sets[i]||{}, log=s.draft||[], mapTeam=i%2;
    const rules=m.rules||defaults,r=round(rules,i,m.bo);
    const bans=rules.mapBan?r.map:0;
    const steps=[
      ...stage("map","BAN",bans,1-mapTeam),
      ...stage("map","PICK",1,mapTeam),
      ...stage("side","陣営選択",1,1-mapTeam)
    ];
    const first=log[bans+1], map=log[bans];
    const phases=groups(order(r));
    for(let k=0;k<2;k++){
      const sv=k?1-first:first, hu=1-sv;
      for(const part of phases){
        const actor=(part.role==="survivor")===(part.action==="PICK")?sv:hu;
        steps.push(...stage(part.role,part.action,part.count,actor,k));
      }
    }
    const k=s.halves?.[0]>=0?1:0;
    const end=k===0?steps.findIndex(x=>x.k===1):steps.length;
    const start=k?steps.findIndex(x=>x.k===1):0;
    const next=log.length<end ? steps[log.length] : null;
    const entries=log.map((value,j)=>({...steps[j],value}));
    const blocked=new Map((rules.blocked[next?.role]||[]).map(name=>[name,"事前BAN"]));
    if(next?.role==="map"){
      for(const j of previousMaps(rules,i,m.bo)){
        const prev=m.sets[j];
        if(prev?.map)blocked.set(prev.map,"使用済み");
      }
    }else if(next && next.role!=="side"){
      const target=next.action==="PICK"?next.actor:1-next.actor;
      for(const j of prior(rules.global,i)){
        const prev=m.sets[j];
        const half=Number(prev.first!==target);
        const team=prev.details?.[next.role==="survivor"?half:1-half];
        const old=next.role==="survivor"?team?.players.slice(0,4):team?.players.slice(4);
        for(const p of old||[])if(p.char)blocked.set(p.char,"グローバルBAN");
      }
    }
    for(const x of entries)if(x.k===next?.k && x.role===next?.role)blocked.set(x.value,x.action);
    return {map,first,k,steps,next,entries,blocked,start,end,log};
  }
  function apply(m,i,value,undo=false){
    const b=read(m,i), s=m.sets[i]??={map:"",first:0,halves:[-1,-1]};
    if(s.halves[1]>=0)throw Error("完了したセットです。");
    const log=s.draft??=[];
    if(undo){
      if(log.length<=b.start)throw Error("前の試合は確定済みです。");
      log.pop();
    }else{
      const n=b.next;
      if(!n||b.blocked.has(value)||(n.role==="side"?![0,1].includes(value):!Catalog[n.role].some(x=>x.name===value)))
        throw Error("この選択はできません。");
      log.push(value);
    }
    const a=read(m,i);
    s.map=a.map||"";
    s.first=a.first??0;
    const items=a.entries.filter(x=>x.k===a.k);
    const picks=role=>items.filter(x=>x.action==="PICK"&&x.role===role).map(x=>x.value);
    const pick=picks("survivor");
    pick[4]=picks("hunter")[0];
    const bans=role=>items.filter(x=>x.role===role && x.action==="BAN").map(x=>x.value).join("、");
    s.details??=[null,null];
    const prev=s.details[a.k];
    s.details[a.k]=items.length?{
      banS:bans("survivor"),banH:bans("hunter"),time:prev?.time||"",
      players:Array.from({length:5},(_,j)=>({name:prev?.players[j]?.name||"",char:pick[j]||"",out:""}))
    }:null;
  }
  return {read,apply,base,round,order,validOrder,groups,validate};
})();
if(typeof module!=="undefined")module.exports=Draft;
