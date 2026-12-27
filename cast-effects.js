"use strict";
// The effects layer survives board redraws. It never touches the video or the shared record.
const CastEffects=(()=>{
 function decisions(base,f,old){
  const items=[];
  function add(kind,role,name,player=""){
   if(!name||name===Draft.blankBan)return;
   const side=role==="hunter"?1:0;
   const actor=f.sv==null?null:f.sv^side^Number(kind==="BAN");
   const team=f.m?.teams[actor];
   items.push({kind,role,name,team,player,key:[kind,role,name].join("/")});
  }
  f.bans.forEach((row,j)=>row.forEach(name=>add("BAN",j?"hunter":"survivor",name)));
  f.players.forEach((p,j)=>{
   // A lock mark can flicker during talent selection. Don't replay the
   // same portrait when its checkmark returns without a change of pick.
   if(p.char&&(p.char===base.players[j]?.char||p.char===f.confirmed?.[j]||
     f.scene===2&&old?.items.some(x=>x.kind==="PICK"&&x.name===p.char)))
    add("PICK",j===4?"hunter":"survivor",p.char,p.name);
  });
  // Resolve simultaneous server updates in the tournament's custom order.
  if(base.m?.bp){
   const order=Draft.read(base.m,base.i).entries.filter(x=>x.k===base.k).map(x=>x.value);
   const rank=x=>order.includes(x.name)?order.indexOf(x.name):Infinity;
   items.sort((a,b)=>rank(a)-rank(b));
  }
  return items;
 }
 const steel=`<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
   <linearGradient id="fxSteel" x1="0" x2=".22" y2="1">
    <stop stop-color="#3d3740"/><stop offset=".16" stop-color="#fff1d6"/><stop offset=".34" stop-color="#857e7c"/>
    <stop offset=".54" stop-color="#242431"/><stop offset=".78" stop-color="#a6978e"/><stop offset="1" stop-color="#332531"/>
   </linearGradient>
   <pattern id="fxLinks" width="88" height="56" patternUnits="userSpaceOnUse">
    <rect x="15" y="12" width="58" height="32" rx="16" stroke="#100e14" stroke-width="15" fill="none"/>
    <rect x="15" y="11" width="58" height="32" rx="16" stroke="url(#fxSteel)" stroke-width="11" fill="none"/>
    <path d="M-4 28H26 M62 28H92" stroke="#100d11" stroke-width="17" stroke-linecap="round"/>
    <path d="M-4 27H26 M62 27H92" stroke="url(#fxSteel)" stroke-width="12" stroke-linecap="round"/>
    <path d="M0 23H25M63 23H88" stroke="#e1c7ae" stroke-width="2"/>
   </pattern>
  </defs></svg>`;
 function lock(){
  const chain='<svg width="1120" height="56"><rect width="100%" height="100%" fill="url(#fxLinks)"/></svg>';
  return `<div class="fxChain one">${chain}</div><div class="fxChain two">${chain}</div>
   <svg class="fxLock" viewBox="0 0 120 140">
    <path d="M31 66V43a29 29 0 0 1 58 0v23" fill="none" stroke="#130d14" stroke-width="21"/>
    <path d="M31 66V43a29 29 0 0 1 58 0v23" fill="none" stroke="url(#fxSteel)" stroke-width="15"/>
    <path d="M10 54H110V110L60 135 10 110Z" fill="#290f1a" stroke="url(#fxSteel)" stroke-width="9"/>
    <path d="M21 65H99V103L60 122 21 103Z" fill="#841924" stroke="#eda58c" stroke-width="2"/>
    <path d="M55 91a10 10 0 1 1 10 0l3 16H52Z" fill="#180c13"/>
   </svg>`;
 }
 // Shared vertices keep the glass intact until the impact. Split each
 // irregular sector into three pieces that tumble away independently.
 function glass(){
  const count=17;
  const spokes=Array.from({length:count},(_,i)=>{
   const a=2*Math.PI*(i+.15*Math.sin(i*43))/count;
   return [0,60,128,223,351,528,796,1350].map((r,j)=>{
    const theta=a+Math.sin(i*59+j*41)*.068,d=r*(1+.20*Math.sin(i*11+j*22));
    return [Math.round(960+Math.cos(theta)*d),Math.round(514+Math.sin(theta)*d)];
   });
  });
  let pieces="",lines="";
  spokes.forEach((ray,i)=>{
   const j=(i+1)%count,right=spokes[j];
   const joins=[0,1+i%2,3+i%3,7];
   const other=[0,1+j%2,3+j%3,7];
   let path="M"+ray.join("L");
   for(let k=0;k<3;k++){
    const a=joins[k],b=joins[k+1],lo=other[k],hi=other[k+1];
    const points=[...ray.slice(a,b+1),...right.slice(lo,hi+1).reverse()];
    const angle=2*Math.PI*(i+.5)/count,dist=620+((i*113+k*37)%520);
    const dx=Math.round(Math.cos(angle)*dist),dy=Math.round(Math.sin(angle)*dist*.78);
    pieces+=`<polygon points="${points.join(" ")}" fill="url(#fxGlass)" style="--dx:${dx}px;--dy:${dy}px;--turn:${(i*43+k*79)%180-90}deg;--delay:${1040+k*30+i%5*13}ms"/>`;
    if(k<2)path+="M"+ray[b]+"L"+right[hi];
   }
   lines+=`<path d="${path}" pathLength="1" style="animation-delay:${560+i%5*81}ms"/>`;
  });
  return `<svg class="fxGlass" viewBox="0 0 1920 1080">
   <defs><linearGradient id="fxGlass" x1="0" y1="0" x2=".85" y2="1">
   <stop stop-color="#ffdcde" stop-opacity=".8"/><stop offset=".08" stop-color="#720a21" stop-opacity=".7"/>
   <stop offset=".55" stop-color="#170816" stop-opacity=".78"/><stop offset=".63" stop-color="#ffe6e0" stop-opacity=".48"/>
   <stop offset="1" stop-color="#400416" stop-opacity=".2"/></linearGradient></defs>
   <g class="fxSplinters">${pieces}</g><g class="fxFracture">${lines}</g></svg>`;
 }
 const heart=`<svg class="fxHeart" viewBox="0 0 320 300" fill="none">
  <defs><linearGradient id="fxRuby" x1=".3" y1="0" x2=".55" y2="1">
   <stop stop-color="#ff6a57"/><stop offset=".34" stop-color="#db1027"/><stop offset="1" stop-color="#4a0013"/>
  </linearGradient></defs>
  <path fill="url(#fxRuby)" stroke="#ffb096" stroke-width="3" d="M160 279 24 134 17 88 44 43 101 26 160 65 219 26 276 43 303 88 296 134Z"/>
  <path fill="#560114" d="M160 279 24 134 84 153 110 98Zm0 0 136-145-65 28-22-70Z"/>
  <path fill="#ff9980" d="M17 88 44 43 101 26 72 60Zm143-23 59-39 57 17-58-4-54 41Z"/>
  <path fill="#ff574d" d="M160 65 110 98 160 216 209 92 158 125 142 95Z"/>
  <path stroke="#ffbea4" opacity=".65" d="M24 134 110 98 101 26 160 65 209 92 219 26M44 43 84 153 160 279 231 162 276 43M296 134 209 92 160 65 110 98 84 153 160 216 231 162 209 92"/>
  <path stroke="#fff3da" stroke-width="5" d="M4 133H92L112 113 133 162 161 69 180 195 206 133H316"/>
 </svg>`;
 function mount(stage,board,art,line,lineup,mix){
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const toggle=$("#castMotion"),preview=$("#castPreview");
  const layer=document.createElement("div");
  layer.id="castEffects";layer.setAttribute("aria-hidden","true");
  layer.innerHTML=steel+'<div class="fxCut"></div><div class="fxShow"></div>';
  stage.append(layer);
  const cut=layer.querySelector(".fxCut"),show=layer.querySelector(".fxShow");
  let prior,choice,frame,exit,preference=null,example=0,screenAnimations=[];
  const isHunter=x=>x.kind==="PICK"&&x.role==="hunter";
  const pending=[];
  let playing=[],revealedHunter="",stopBreak;
  function stopReveal(){
   mix?.stop();
   if(playing[0]?.key&&isHunter(playing[0])&&exit?.currentTime>=840)revealedHunter=playing[0].name;
   exit?.cancel();exit=null;playing=[];show.replaceChildren();
  }
  try{
   const stored=localStorage.getItem("manorCast.motion");
   if(stored==="on"||stored==="off")preference=stored==="on";
  }catch{}
  // The OS supplies the default until the director explicitly makes a choice.
  const active=()=>preference??!motion.matches;
  function clear(){
   stopBreak?.();stopBreak=null;
   pending.length=0;stopReveal();cut.replaceChildren();
   screenAnimations.forEach(a=>a.cancel());screenAnimations=[];
  }
  function refresh(){
   clear();stage.classList.toggle("motionOn",active());
   if(!toggle)return;
   toggle.setAttribute("aria-pressed",String(active()));
   toggle.textContent=active()?"演出 ON":"演出 OFF";
   preview.disabled=!active();
  }
  const followDevice=()=>{if(preference===null)refresh();};
  motion.addEventListener("change",followDevice);refresh();
  if(toggle)toggle.onclick=()=>{
   preference=!active();refresh();
   try{localStorage.setItem("manorCast.motion",preference?"on":"off");}catch{}
  };
  function transition(next,pane){
   if(next===1){
    if(pane){
     stopBreak=CastBreak.play(board,cut,pane);
     if(stopBreak)mix?.play("glass");
    }
    for(const el of board.querySelectorAll(".onScore,.onTitle,.onRound,.liveNames")){
     const dx=el.classList.contains("onScore")?(el.offsetLeft<900?-100:100):0;
     screenAnimations.push(el.animate([{opacity:0,transform:"translate("+dx+"px,"+(dx?0:38)+"px)"},{opacity:1,transform:"none"}],
      {delay:pane?620:0,fill:"backwards",duration:410,easing:"cubic-bezier(.15,.8,.16,1)"}));
    }
    return;
   }
   if(next===7||next===5)return;
   cut.innerHTML="<i></i><i></i><i></i>";
   const panels=board.querySelectorAll(".onStrip,.draftRail,.onLineup .onPlayer,.onResultTeam,.onRow,.mapCard,.castWaiting section");
   panels.forEach((el,i)=>{
    screenAnimations.push(el.animate([{opacity:0,transform:"translateY(36px)"},{opacity:1,transform:"none"}],
     {delay:95+Math.min(8,i)*26,duration:310,easing:"cubic-bezier(.2,.75,.15,1)",fill:"backwards"}));
   });
  }
  function card(item,test){
   const {kind,role,name,player,team}=item,ban=kind==="BAN";
   if(isHunter(item))return `<div class="fxCard fxHunter">
    <div class="fxHuntBackdrop"></div>
    <svg class="fxHuntWord" viewBox="0 0 1920 500"><text x="960" y="410" text-anchor="middle" textLength="1790" lengthAdjust="spacingAndGlyphs">HUNTER</text></svg>
    <div class="fxPortrait">${imageFor(name)?.portrait?picture(name):""}${art(name)}</div>
    <div class="fxHuntHead">${test?"PREVIEW　/　":""}HUNTER PICK</div>
    <div class="fxHuntName">
     <div class="fxName">${line(name,16)}</div>
     <div class="fxTeam">${line(team,14)}${player?"　／　"+line(player,14):""}</div>
    </div>
    <div class="fxPulse">${heart}</div>${glass()}
   </div>`;
   const sparks=Array.from({length:20},(_,i)=>`<i style="--angle:${i*137}deg;--dist:${115+i*10}px"></i>`).join("");
   return `<div class="fxCard ${ban?"fxBan":"fxPick"}">
    <div class="fxHalo"></div>
    <div class="fxPortrait">${imageFor(name)?.portrait?picture(name):""}${art(name)}</div>
    <div class="fxHardware">${ban?lock():'<div class="fxStar"></div>'}</div>
    <div class="fxBurst">${sparks}</div>
    <div class="fxType">
     <div class="fxRole">${test?"PREVIEW　／　":""}${role==="hunter"?"HUNTER":"SURVIVOR"}</div>
     <div class="fxAction">${kind}</div>
     <div class="fxName" style="font-size:${Math.min(82,Math.floor(636/Array.from(name).length))}px">${line(name,16)}</div>
     <div class="fxTeam">${line(team,11)}${player?"　／　"+line(player,10):""}</div>
    </div></div>`;
  }
  function play(items,test=false){
   stopReveal();
   playing=items;
   mix?.play(isHunter(items[0])?"hunter":items[0].kind==="BAN"?"ban":"pick");
   show.innerHTML=items.map(x=>card(x,test)).join("");
   for(const img of show.querySelectorAll("img[data-icon]")){
    const ready=()=>{if(img.naturalWidth&&img.dataset.icon)img.classList.add("loaded");};
    img.addEventListener("load",ready,{once:true});ready();
   }
   show.classList.toggle("fxPair",items.length===2);
   if(isHunter(items[0]))for(const animation of show.querySelector(".fxHunter").getAnimations({subtree:true}))animation.playbackRate=1.55;
   exit=show.animate([{opacity:0},{opacity:1,offset:.08},{opacity:1,offset:.83},{opacity:0}],
    {duration:isHunter(items[0])?2750:pending.length?1340:items.length===2?2150:1830,fill:"forwards"});
   exit.onfinish=e=>{
    if(e.target!==exit)return;
    stopReveal();nextBatch();
   };
  }
  function nextBatch(){
   if(!pending.length||playing.length)return;
   play(pending.splice(0,isHunter(pending[0])||isHunter(pending[1]||{})?1:2));
  }
  if(preview)preview.onclick=()=>{
   clear();
   const step=example++%4,kind=step?"PICK":"BAN",role=step===2?"hunter":"survivor";
   if(step===3){
    const temp=document.createElement("template");
    temp.innerHTML=lineup(frame);
    stopBreak=CastBreak.play(board,cut,temp.content.firstElementChild,true);
    if(stopBreak)mix?.play("glass",530);
    preview.blur();return;
   }
   const existing=prior?.items.find(x=>x.kind===kind&&x.role===role);
   play([existing||{kind,role,name:step===2?"書記官":Catalog.survivor[step].name,team:frame?.m?.teams[0]}],true);
   preview.blur();
  };
  function update(data,base,f,next,auto,outgoing){
   const id=JSON.stringify([data.matches.length,f.i,f.k]);
   const old=prior,from=choice;
   const items=decisions(base,f,old?.id===id?old:null);
   prior={id,items,map:f.map,bans:f.maps};choice=next;frame=f;
   const switched=next!==from;
   if(switched||old?.id!==id)clear();
   if(old?.id!==id||next===8||next===6)revealedHunter="";
   if(!active()||!old)return;
   if(switched)transition(next,auto&&old.id===id&&from===3?outgoing:null);
   if(old.id!==id||f.done||f.judge)return;
   // Never cover spawn selection. If the first reliable hunter name came
   // from that screen, break the glass on the hunter's panel at load time.
   const hunter=f.players[4]?.char;
   if(auto&&next===3&&from===7&&hunter&&hunter!==revealedHunter){
    revealedHunter=hunter;
    mix?.play("late");
    show.innerHTML=`<div class="fxLate"><div class="fxPulse">${heart}</div>${glass()}</div>`;
    exit=show.animate([{opacity:1},{opacity:1,offset:.8},{opacity:0}],{duration:2080});
    exit.onfinish=e=>{if(e.target===exit)stopReveal();};
   }
   if(next===8&&!switched&&(f.map!==old.map||f.maps.length>old.bans.length)){
    const name=f.map||f.maps.at(-1);
    const tile=[...board.querySelectorAll(".mapCard")].find(x=>x.querySelector("b").textContent===name);
    if(tile)screenAnimations.push(tile.animate([{transform:"scale(.92)",filter:"brightness(1.65)"},{transform:"scale(1)",filter:"none"}],{duration:450}));
   }
   // A manual scene change never replays old picks. The final hunter may
   // complete the draft and automatically enter live on the same update.
   const last=auto&&from===2&&next===1&&!f.scene;
   if(next!==2&&next!==5&&!last)return;
   const added=items.filter(x=>!old.items.some(y=>x.key===y.key));
   // Never truncate the first pair when a subsequent BAN also confirms them.
   const valid=x=>items.some(y=>x.key===y.key);
   for(let i=pending.length-1;i>=0;i--)if(!valid(pending[i]))pending.splice(i,1);
   if(playing.some(x=>x.key&&!valid(x)))stopReveal();
   pending.push(...added);
   const priority=x=>isHunter(x)?0:x.kind==="PICK"?1:2;
   pending.sort((a,b)=>priority(a)-priority(b));
   if(added.some(isHunter))stopReveal();
   nextBatch();
  }
  return {update,destroy(){clear();motion.removeEventListener("change",followDevice);layer.remove();}};
 }
 return {mount};
})();
