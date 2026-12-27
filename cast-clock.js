"use strict";
// Local broadcast time only. Expiry never submits a choice or changes scene.
const CastClock=(()=>{
 const steps=[
  ["サバイバー BAN ①・2人",40],["サバイバー PICK ①・2人",40],
  ["サバイバー BAN ②・1人",40],["サバイバー PICK ②・1人",40],
  ["サバイバー BAN ③・1人",40],["サバイバー PICK ③・1人",40],
  ["担当キャラ決定",30],["サバイバー天賦",60],["ハンター PICK",20],["ハンター天賦",40],
  ["サバイバー エリア選択",30],["ハンター エリア選択",20],["ゲーム開始待機",60]
 ];
 const actor=i=>[0,2,4,8,9,11].includes(i)?"hunter":i===12?"":"survivor";
 function identify(res,current){
  const last=current?.index;
  const {seconds,side,waiting}=res.clock||{};
  if(res.kind==="area"){
   if(res.grid?.cells.includes("hunter")||seconds>30)return 12;
   if(res.ready||res.checks?.every(Boolean))return 11;
   return 10;
  }
  const s=res.picks.slice(0,4).filter(Boolean).length,b=res.bans[0].filter(Boolean).length;
  // Read whose clock is running even when a character is obscured or the
  // stable portrait/phase vote still reflects the previous frame.
  if(side==="survivor"&&seconds>40&&(res.assigning||res.phase==="サバイバー天賦"))return 7;
  if(side==="hunter"&&(s===4||last>=7&&s>=3)){
   return seconds>20||res.phase==="ハンター天賦"||last===9&&res.picks[4]?9:8;
  }
  if(!side&&res.phase==="天賦確定")return 9;
  if(side!=="survivor"&&res.phase==="ハンター天賦")return 9;
  if(side!=="hunter"&&res.phase==="サバイバー天賦")return 7;
  if(side&&current?.waiting&&last<9&&actor(last+1)===side&&seconds<=steps[last+1][1]){
   if(last>=5||s<4&&b<=(last<2?2:last<4?3:4))return last+1;
  }
  if(res.picks[4]||res.phase==="ハンター PICK")return 8;
  if(waiting&&last===7&&s===4)return 7;
  if(s===4&&side==="survivor"&&res.assigning&&(seconds>30||last===7))return 7;
  if(res.phase==="サバイバー確定"||s===4&&res.assigning)return 6;
  if(waiting){
   // Between steps the game shows the completed group, not the next one.
   if(s===4)return 5;
   if(b>=4)return 4;
   if(s>=3)return 3;
   if(b>=3)return 2;
   return s>=2?1:0;
  }
  if(!side&&res.phase==="ハンター BAN")return null;
  if(side==="hunter"||!side&&res.phase==="サバイバー BAN")return s>=3?4:s>=2?2:0;
  return b>=4?5:b>=3?3:1;
 }
 function create(){
  let current,pending,recovery;
  function reset(){current=pending=recovery=null;}
  function start(index,waiting,seconds,now,source){
   const cap=waiting?5:steps[index][1];
   const n=Number.isInteger(seconds)&&seconds>=0&&seconds<=cap?seconds:null;
   current={index,waiting,cap,end:now+1000*(n??cap),seen:n==null?null:now,number:n,manual:source==="manual",
    verifyAreaUntil:index===12&&n>30?now+1800:0};
   pending=recovery=null;
  }
  function snapshot(now){
   if(!current)return null;
   let {index,waiting,cap,end,seen,manual}=current;
   // If the next clock is hidden, estimate just the following step. Never
   // free-run through several choices or enter the area scene on a timer.
   if(waiting&&now>=end&&index<9){
    index++;waiting=false;cap=steps[index][1];end+=cap*1000;seen=null;manual=false;
   }
   const left=Math.max(0,end-now);
   return {index,waiting,cap,label:waiting?"次は "+steps[index+1][0]:steps[index][0],
    seconds:Math.ceil(left/1000),fraction:left/(cap*1000),
    source:manual?"手動":seen!=null&&now-seen<=1800?"映像":"推定"};
  }
  function observe(res,now=performance.now(),live=true){
   const step=identify(res,live?current:null);
   if(step==null){reset();return;}
   const waiting=step<10&&(!!res.clock?.waiting||res.phase==="天賦確定"&&!res.clock?.side);
   let seconds=res.clock?.seconds;
   if(waiting||seconds>steps[step][1])seconds=undefined;
   if(live&&current){
    // Each half starts with a reset. Never rewind on a single lost portrait,
    // a dimmed ready check or a delayed frame from the preceding step.
    if(step<current.index||step===current.index&&current.waiting&&!waiting){
     // A false wait or a single misread of the area header must not lock
     // out the real clock. Require two matching reads of that same turn.
     const draftClock=current.index<10&&res.clock?.side===actor(step);
     const sameTurn=step===current.index||draftClock||step>=10&&now<current.verifyAreaUntil;
     if(!sameTurn||current.manual||seconds==null){recovery=null;return;}
     if(!recovery||recovery.step!==step||now-recovery.time>1200||Math.abs(recovery.n-seconds)>1){
      recovery={step,n:seconds,time:now};return;
     }
     start(step,false,seconds,now);return;
    }
    recovery=null;
   }
   if(!current||step!==current.index||waiting!==current.waiting){
    start(step,waiting,seconds,now);return;
   }
   if(seconds==null)return;
   if(live&&current.number===seconds&&!current.manual){pending=null;return;}
   const drift=seconds-snapshot(now).seconds;
   if(live&&!current.manual&&Math.abs(drift)>1){
    if(!pending||now-pending.time>1200||Math.abs(pending.n-seconds)>1){
     pending={n:seconds,time:now};return;
    }
   }
   pending=null;
   // Multiple reads of a single displayed second must not restart it.
   const target=now+seconds*1000;
   // A reading spans a full second. Keep the deadline inside that
   // interval without extending every tick by the scan latency.
   current.end=live&&current.seen!=null&&!current.manual&&Math.abs(drift)<=1&&seconds>0?
    Math.max(target-999,Math.min(target,current.end)):target;
   current.manual=false;current.number=seconds;current.seen=now;
  }
  return {observe,snapshot,reset,set:(step,wait,seconds,now=performance.now())=>start(step,wait,seconds,now,"manual")};
 }
 const clock=create();
 let enabled=true,tick;
 // One compositor animation per deadline. The OCR scan and the integer
 // readout can stall on the main thread without stepping the bar.
 function progress(el,v,now){
  const bar=el.querySelector(".clockFill"),old=bar.run;
  const span=v.cap*1000,left=v.fraction*span,end=now+left;
  const key=v.index+"/"+v.waiting;
  const same=old?.key===key;
  if(same&&Math.abs(end-old.end)<65)return;
  const scale=n=>"scaleX("+Math.max(0,Math.min(n,1))+")";
  const from=same?Number(new DOMMatrixReadOnly(getComputedStyle(bar).transform).a):v.fraction;
  old?.motion.cancel();
  bar.style.transform=scale(0);
  if(!left){bar.run=null;return;}
  const frames=[{transform:scale(from)}];
  if(same&&left>450){
   // Blend large corrections briefly. Small delays are spread over the
   // next seconds so the bar never stutters or backs up on each OCR read.
   const blend=Math.abs(end-old.end)>1250?350:Math.max(1000,end-old.end+300);
   if(left>blend)frames.push({transform:scale((left-blend)/span),offset:blend/left});
  }
  frames.push({transform:scale(0)});
  bar.run={key,end,motion:bar.animate(frames,{duration:left,easing:"linear"})};
 }
 function paint(){
  const el=document.querySelector("#castBoard .castClock");
  if(!el)return;
  const now=performance.now(),value=clock.snapshot(now);
  el.hidden=!value||!enabled||((value.index>=10)!==!!el.closest(".spawn"));
  if(el.hidden){
   const bar=el.querySelector(".clockFill");
   bar.run?.motion.cancel();bar.run=null;return;
  }
  const {label,seconds,waiting,source}=value;
  const key=[label,seconds,waiting,source].join("/");
  if(el.dataset.value!==key){
   el.dataset.value=key;
   el.dataset.side=waiting?"":actor(value.index);
   el.dataset.urgent=String(!waiting&&seconds<=5);
   el.querySelector("b").textContent=label;
   el.querySelector("span").textContent=(waiting?"待機　":"残り　")+source;
   el.querySelector("em").textContent=String(seconds).padStart(2,"0");
  }
  progress(el,value,now);tick?.(value);
 }
 function mount(stage,onTick){
  tick=onTick;
  try{enabled=localStorage.getItem("manorCast.clock")!=="off";}catch{}
  const timer=setInterval(()=>{if(!stage.isConnected){clearInterval(timer);return;}paint();},100);
 }
 function controls(el){
  const choices=steps.flatMap(([label,limit],i)=>[
   '<option value="'+i+'">'+label+'（'+limit+'秒）</option>',
   ...(i<10?['<option value="'+i+'w">待機 5秒 ／ 次は '+steps[i+1][0]+'</option>']:[])
  ]);
  el.innerHTML='<label><input type="checkbox" '+(enabled?"checked":"")+'> 残り時間を配信に表示</label>'+
   '<details><summary>タイマーの補正</summary><p>映像の秒数を優先します。読み取れない間は推定表示です。カウントがゼロになっても選択や試合は自動確定しません。</p>'+
   '<div class="analysisTools"><select aria-label="進行段階">'+choices.join("")+'</select><input type="number" min="0" aria-label="残り秒数" style="width:86px">秒'+
   '<button class="outline" type="button">今の段階に合わせる</button><button class="text" type="button">再検出</button></div></details>';
  const enabledBox=el.querySelector("input"),select=el.querySelector("select"),number=el.querySelector("input[type=number]");
  const [set,auto]=el.querySelectorAll("button");
  enabledBox.onchange=()=>{
   enabled=enabledBox.checked;paint();
   try{localStorage.setItem("manorCast.clock",enabled?"on":"off");}catch{}
  };
  const limit=()=>select.value.endsWith("w")?5:steps[parseInt(select.value,10)][1];
  const fill=()=>{
   const v=clock.snapshot(performance.now());
   if(v)select.value=v.index+(v.waiting?"w":"");
   number.max=limit();number.value=v?.seconds??limit();
  };
  fill();el.querySelector("details").ontoggle=e=>{if(e.target.open)fill();};
  select.onchange=()=>{number.max=number.value=limit();};
  set.onclick=()=>{
   if(!number.reportValidity())return;
   clock.set(parseInt(select.value,10),select.value.endsWith("w"),number.value===""?limit():+number.value);
   paint();
  };
  auto.onclick=()=>{clock.reset();paint();};
 }
 return {create,steps,observe:clock.observe,reset:clock.reset,paint,mount,controls,
  html:'<div class="castClock" hidden><div><span></span><b></b></div><em></em><i class="clockFill" aria-hidden="true"></i></div>'};
})();
if(typeof module!=="undefined")module.exports=CastClock;
