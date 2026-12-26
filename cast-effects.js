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
 function mount(stage,board,art,line){
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const toggle=$("#castMotion"),preview=$("#castPreview");
  const layer=document.createElement("div");
  layer.id="castEffects";layer.setAttribute("aria-hidden","true");
  layer.innerHTML=steel+'<div class="fxCut"></div><div class="fxShow"></div>';
  stage.append(layer);
  const cut=layer.querySelector(".fxCut"),show=layer.querySelector(".fxShow");
  let prior,choice,frame,exit,preference=null,example=0,screenAnimations=[];
  try{
   const stored=localStorage.getItem("manorCast.motion");
   if(stored==="on"||stored==="off")preference=stored==="on";
  }catch{}
  // The OS supplies the default until the director explicitly makes a choice.
  const active=()=>preference??!motion.matches;
  function clear(){
   exit?.cancel();show.replaceChildren();cut.replaceChildren();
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
  function transition(next){
   // Leave the entire area selection and the first live frame unobstructed.
   if(next===1){
    for(const el of board.querySelectorAll(".onScore,.onTitle,.onRound,.liveNames")){
     const dx=el.classList.contains("onScore")?(el.offsetLeft<900?-100:100):0;
     screenAnimations.push(el.animate([{opacity:0,transform:"translate("+dx+"px,"+(dx?0:38)+"px)"},{opacity:1,transform:"none"}],
      {duration:410,easing:"cubic-bezier(.15,.8,.16,1)"}));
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
   exit?.cancel();
   show.innerHTML=items.map(x=>card(x,test)).join("");
   for(const img of show.querySelectorAll("img[data-icon]")){
    const ready=()=>{if(img.naturalWidth&&img.dataset.icon)img.classList.add("loaded");};
    img.addEventListener("load",ready,{once:true});ready();
   }
   show.classList.toggle("fxPair",items.length===2);
   exit=show.animate([{opacity:0},{opacity:1,offset:.08},{opacity:1,offset:.83},{opacity:0}],
    {duration:items.length===2?2150:1830,fill:"forwards"});
   exit.onfinish=e=>{if(e.target===exit)show.replaceChildren();};
  }
  if(preview)preview.onclick=()=>{
   const kind=example++%2?"PICK":"BAN";
   const existing=prior?.items.find(x=>x.kind===kind);
   play([existing||{kind,role:"survivor",name:Catalog.survivor[kind==="BAN"?0:1].name,team:frame?.m?.teams[0]}],true);
   preview.blur();
  };
  function update(data,base,f,next,auto){
   const id=JSON.stringify([data.matches.length,f.i,f.k]);
   const old=prior,from=choice;
   const items=decisions(base,f,old?.id===id?old:null);
   prior={id,items,map:f.map,bans:f.maps};choice=next;frame=f;
   const switched=next!==from;
   if(switched||old?.id!==id)clear();
   if(!active()||!old)return;
   if(switched)transition(next);
   if(old.id!==id||f.done||f.judge)return;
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
   const removed=old.items.some(x=>!items.some(y=>x.key===y.key));
   if(removed){exit?.cancel();show.replaceChildren();}
   if(added.length)play(added.slice(-2));
  }
  return {update,destroy(){clear();motion.removeEventListener("change",followDevice);layer.remove();}};
 }
 return {mount};
})();
