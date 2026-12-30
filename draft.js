"use strict";
// Each decision is one element in an ordered, undoable log.
const Draft = (() => {
  // A deliberate pass must survive the draft log and the delimited BAN lists.
  // An empty string still means an unread or unfilled slot.
  const blankBan="空白";
  // Lowercase means BAN, uppercase means PICK. Each character is one decision.
  const base=()=>({
    points:[0,1,2,3,5], mapBan:true, maps:"all", global:"standard",
    blocked:{map:[],survivor:[],hunter:[]}, reuse:{},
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
  // Each target set can independently refer to any earlier regular sets.
  // Overtime stays at index 9 even when the series length changes.
  function sources(rules,key,i,bo){
    // Before role-specific settings both sides used the same global rule.
    if(key==="hunterGlobal"&&rules.hunterGlobal==null)key="global";
    const mode=rules[key];
    if(mode==="custom"){
      const selected=rules.reuse?.[key]?.[i===bo?9:i]||[];
      return Array.from({length:i},(_,j)=>j).filter(j=>selected.includes(j));
    }
    if(key==="maps" && mode==="all" && i===9 && i===bo)return [];
    return prior(mode,i);
  }
  function customize(rules,key,bo){
    if(rules[key]==="custom")return;
    rules.reuse??={};
    rules.reuse[key]=Array.from({length:10},(_,i)=>sources(rules,key,i===9?bo:i,i===9?bo:9));
    rules[key]="custom";
  }
  const globalKey=role=>role==="hunter"?"hunterGlobal":"global";
  const planned=(rules,i,bo)=>rules?.schedule?.[i===bo?9:i]||"";
  const mapBans=(rules,i,bo)=>!planned(rules,i,bo)&&rules.mapBan?round(rules,i,bo).map:0;
  function validate(rules,bo,bp=true,fixed=false,pointsOnly=false){
    if(!Number.isInteger(bo)||bo<1||bo>9||(!fixed&&!pointsOnly&&bo%2===0))throw Error("対戦形式と試合数を確認してください。");

    const uint=v=>Number.isSafeInteger(v)&&v>=0;
    const scale=a=>Array.isArray(a)&&a.length===5&&a.every(v=>uint(v)&&v<=999);
    if(!scale(rules.points)||rules.hunterPoints!==undefined&&!scale(rules.hunterPoints))throw Error("配点は0〜999の整数で入力してください。");
    if(rules.scoring==="chairs"&&(!uint(rules.chairValue)||rules.chairValue<1||rules.chairValue>99))throw Error("吊り1回の配点は1〜99の整数で入力してください。");

    const available=role=>Catalog[role].length-rules.blocked[role].length;
    for(let i=0;i<bo+Number(!fixed&&!pointsOnly);i++){
      const name=i===bo?"延長戦":"第"+(i+1)+(fixed?"試合":"セット");
      const r=round(rules,i,bo);
      const map=planned(rules,i,bo);
      if(map&&bp&&rules.blocked.map.includes(map))throw Error(name+"の指定マップは事前BANされています。マップか事前BANを変更してください。");
      if(!bp)continue;
      const past=sources(rules,"maps",i,bo).map(j=>planned(rules,j,bo));
      const usedMaps=past.filter(x=>!x).length+new Set(past.filter(Boolean)).size;
      for(const [key,label,picks,used] of [
        ["map","マップ",1,usedMaps],
        ["survivor","サバイバー",4,4*sources(rules,"global",i,bo).length],["hunter","ハンター",1,sources(rules,"hunterGlobal",i,bo).length]
      ]){
        if(key==="map"&&map)continue;
        const count=key==="map"?mapBans(rules,i,bo):r[key];
        if(!uint(count))throw Error(name+"の"+label+"のBAN数は0以上の整数で入力してください。");
        const left=available(key)-used-count;
        if(left<picks)throw Error(name+"で"+label+"が"+(picks-left)+"つ不足します。事前BAN・BAN数・再使用制限を見直してください。");
      }
      if(!validOrder(order(r),r))throw Error(name+"のBANは同じ陣営の最後のPICKより前に置いてください。");
    }
  }
  const stage = (role, action, count, actor, k=-1) =>
    Array.from({length:count},(_,idx)=>({role,action,actor,k,num:idx+1,count}));
  // Alternate from the most recent explicit choice. Old records start with A.
  function opening(m,i){
    for(let j=i;j>=0;j--){
      const team=m.sets[j]?.opening;
      if(team===0||team===1)return team^((i-j)%2);
    }
    return i%2;
  }
  function configure(m,i,team,sidePlan){
    if(![0,1].includes(team)||![null,0,1].includes(sidePlan))throw Error("先攻と陣営を確認してください。");
    const s=m.sets[i]??={map:"",first:0,halves:[-1,-1]};
    if(s.draft?.length||s.halves.some(n=>n>=0))throw Error("このセットの選択はすでに始まっています。");
    s.opening=team;
    if(planned(m.rules,i,m.bo)){
      s.map=planned(m.rules,i,m.bo);
      s.first=m.fixed?0:sidePlan??0;
    }
    if(m.fixed||sidePlan===null)delete s.sidePlan;
    else s.sidePlan=sidePlan;
  }
  function read(m,i) {
    const s=m.sets[i]||{}, log=s.draft||[], mapTeam=opening(m,i);
    const rules=m.rules||defaults,r=round(rules,i,m.bo);
    const bans=mapBans(rules,i,m.bo),preset=planned(rules,i,m.bo);
    const preselected=!!preset&&s.sidePlan!=null;
    const sideIndex=preset?0:bans+1;
    const steps=[
      ...stage("map","BAN",bans,1-mapTeam),
      ...stage("map","PICK",preset?0:1,mapTeam),
      ...stage("side","陣営選択",m.fixed||preselected?0:1,1-mapTeam)
    ];
    const first=m.fixed?0:preselected?s.sidePlan:log[sideIndex], map=preset||log[bans];
    const phases=groups(order(r));
    for(let k=0;k<(m.fixed?1:2);k++){
      const sv=k?1-first:first, hu=1-sv;
      for(const part of phases){
        const actor=(part.role==="survivor")===(part.action==="PICK")?sv:hu;
        steps.push(...stage(part.role,part.action,part.count,actor,k));
      }
    }
    const k=!m.fixed&&s.halves?.[0]>=0?1:0;
    const end=!m.fixed&&k===0?steps.findIndex(x=>x.k===1):steps.length;
    const start=k?steps.findIndex(x=>x.k===1):0;
    const next=log.length<end ? steps[log.length] : null;
    const entries=log.map((value,j)=>({...steps[j],value}));
    const blocked=new Map((rules.blocked[next?.role]||[]).map(name=>[name,"事前BAN"]));
    if(next?.role==="map"){
      for(const j of sources(rules,"maps",i,m.bo)){
        const prev=m.sets[j];
        if(prev?.map)blocked.set(prev.map,"使用済み");
      }
    }else if(next && next.role!=="side"){
      const target=next.action==="PICK"?next.actor:1-next.actor;
      for(const j of sources(rules,globalKey(next.role),i,m.bo)){
        const prev=m.sets[j];
        const half=Number(prev.first!==target);
        const team=prev.details?.[next.role==="survivor"?half:1-half];
        const old=next.role==="survivor"?team?.players.slice(0,4):team?.players.slice(4);
        for(const p of old||[])if(p.char)blocked.set(p.char,"グローバルBAN");
      }
    }
    for(const x of entries)if(x.value!==blankBan&&x.k===next?.k&&x.role===next?.role)blocked.set(x.value,x.action);
    return {map,preset,first,mapTeam,sidePlan:s.sidePlan,k,steps,next,entries,blocked,start,end,log};
  }
  function apply(m,i,value,undo=false){
    const b=read(m,i), s=m.sets[i]??={map:"",first:0,halves:[-1,-1]};
    if(s.halves[m.fixed?0:1]>=0)throw Error("結果が確定しています。");
    const log=s.draft??=[];
    if(undo){
      if(log.length<=b.start)throw Error("前の試合は確定済みです。");
      if(b.entries.at(-1).role==="side")delete s.sidePlan;
      log.pop();
    }else{
      const n=b.next;
      const pass=n?.action==="BAN"&&value===blankBan;
      if(!n||b.blocked.has(value)||(!pass&&(n.role==="side"?![0,1].includes(value):!Catalog[n.role].some(x=>x.name===value))))
        throw Error("この選択はできません。");
      log.push(value);
      // Record the preselected side as a normal step so it can be undone independently.
      if(!m.fixed&&n.role==="map"&&n.action==="PICK"&&[0,1].includes(s.sidePlan))log.push(s.sidePlan);
    }
    delete s.autoSeats;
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
    s.details[a.k]=items.length||a.first!=null&&prev?.players.some(p=>p.name)?{
      banS:bans("survivor"),banH:bans("hunter"),time:prev?.time||"",
      players:Array.from({length:5},(_,j)=>({name:prev?.players[j]?.name||"",char:pick[j]||"",out:""}))
    }:null;
  }
  return {blankBan,planned,globalKey,read,apply,opening,configure,base,round,sources,customize,mapBans,order,validOrder,groups,validate};
})();
if(typeof module!=="undefined")module.exports=Draft;
