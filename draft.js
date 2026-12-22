"use strict";
// Each decision is one element in an ordered, undoable log.
const Draft = (() => {
  const stage = (role, action, count, actor, k=-1) =>
    Array.from({length:count},(_,idx)=>({role,action,actor,k,num:idx+1,count}));
  function read(m,i) {
    const s=m.sets[i]||{}, log=s.draft||[], mapTeam=i%2;
    const bans=i===m.bo ? 0 : [2,1,1][i]||0;
    const steps=[
      ...stage("map","BAN",bans,1-mapTeam),
      ...stage("map","PICK",1,mapTeam),
      ...stage("side","陣営選択",1,1-mapTeam)
    ];
    const first=log[bans+1], map=log[bans];
    const limit=i===m.bo ? 2 : Math.min(i,2);
    for(let k=0;k<2;k++){
      const sv=k?1-first:first, hu=1-sv;
      steps.push(...stage("survivor","BAN",2,hu,k),
        ...stage("hunter","BAN",limit,sv,k),
        ...stage("survivor","PICK",2,sv,k),
        ...stage("survivor","BAN",1,hu,k),
        ...stage("survivor","PICK",1,sv,k),
        ...stage("survivor","BAN",1,hu,k),
        ...stage("survivor","PICK",1,sv,k),
        ...stage("hunter","PICK",1,hu,k));
    }
    const k=s.halves?.[0]>=0?1:0;
    const end=k===0?steps.findIndex(x=>x.k===1):steps.length;
    const start=k?steps.findIndex(x=>x.k===1):0;
    const next=log.length<end ? steps[log.length] : null;
    const entries=log.map((value,j)=>({...steps[j],value}));
    const blocked=new Map();
    if(next?.role==="map"){
      for(const prev of m.sets.slice(0,i)) if(prev.map)blocked.set(prev.map,"使用済み");
      // BO9 can exhaust the map pool before overtime.
      if(i===9 && i===m.bo)blocked.clear();
    }else if(next && next.role!=="side"){
      const target=next.action==="PICK"?next.actor:1-next.actor;
      for(const prev of m.sets.slice(0,Math.min(i,4))){
        const half=Number(prev.first!==target);
        const team=prev.details?.[next.role==="survivor"?half:1-half];
        const old=next.role==="survivor"?team?.players.slice(0,4):team?.players.slice(4);
        for(const p of old||[])if(p.char)blocked.set(p.char,"全体BAN");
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
    const pick=items.filter(x=>x.action==="PICK").map(x=>x.value);
    const bans=role=>items.filter(x=>x.role===role && x.action==="BAN").map(x=>x.value).join("、");
    s.details??=[null,null];
    const prev=s.details[a.k];
    s.details[a.k]=items.length?{
      banS:bans("survivor"),banH:bans("hunter"),time:prev?.time||"",
      players:Array.from({length:5},(_,j)=>({name:prev?.players[j]?.name||"",char:pick[j]||"",out:""}))
    }:null;
  }
  return {read,apply};
})();
if(typeof module!=="undefined")module.exports=Draft;
