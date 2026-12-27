"use strict";
// All sounds are short, local Web Audio effects. No loops or remote samples.
const CastAudio=(()=>{
 function render(ctx,out,kind,at){
  const air=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
  const samples=air.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  function hit(t,d,hz,end,peak,attack=.004,q=0){
   const start=at+t,node=q?ctx.createBufferSource():ctx.createOscillator(),amp=ctx.createGain();
   let tone=node;
   if(q){
    node.buffer=air;tone=ctx.createBiquadFilter();tone.type="bandpass";tone.Q.value=q;node.connect(tone);
   }
   tone.frequency.setValueAtTime(hz,start);
   tone.frequency.exponentialRampToValueAtTime(end,start+d);
   amp.gain.setValueAtTime(0,start);
   amp.gain.linearRampToValueAtTime(peak,start+attack);
   amp.gain.exponentialRampToValueAtTime(.0001,start+d);
   tone.connect(amp).connect(out);
   if(q)node.start(start,Math.random()*(.98-d));else node.start(start);
   node.stop(start+d+.01);
  }
  function impact(t,size){
   hit(t,.33,161,45,size*.62,.009);
   hit(t,.18,780,160,size*.78,.003,.85);
  }
  function glint(t,hz,level,tail){
   hit(t,tail,hz,hz*.989,level);
   hit(t,tail*.7,hz*1.48,hz*1.47,level*.45);
  }
  if(kind==="ban"){
   // A moving chain, then the heavy latch.
   hit(.05,.45,550,4200,.48,.23,1);
   for(let j=0;j<9;j++){
    const t=.14+j*.043+Math.random()*.024;
    hit(t,.114,4700,1450,.5,.002,1.3);
    glint(t,1250+Math.random()*1700,.055,.11);
   }
   impact(.51,1);hit(.53,.2,3800,800,.45,.001,1.2);
   glint(.52,785,.125,.24);glint(.54,1231,.061,.32);
  }else if(kind==="pick"){
   hit(.02,.56,250,3700,.56,.23,.85);
   impact(.275,.72);
   glint(.3,1110,.15,.64);glint(.33,2490,.062,.53);glint(.388,3270,.045,.55);
  }else if(kind==="glass"){
   hit(.01,.38,870,4100,.34,.18,1.1);
   for(let j=0;j<6;j++)hit(.05*j+Math.random()*.035,.068,3400,2100,.44,.002,1.3);
   impact(.33,.8);hit(.338,.52,5600,830,.78,.005,1.2);
   hit(.39,.73,3400,5400,.51,.018,.92);
   for(let j=0;j<34;j++){
    const t=.35+j*j*.00092+Math.random()*.052,k=1-j/42;
    hit(t,.09,4800,2260,k*.28,.002,1.5);
    glint(t,1460+Math.random()*2840,k*.065,.14+(j%5)*.05);
   }
  }else{
   const speed=kind==="late"?1:1.55;
   for(const [time,force] of [[.17,.88],[.38,.48],[.73,1],[.96,.5]]){
    const t=time/speed;
    hit(t,.265,113,46,.72*force,.013);
    hit(t,.18,183,98,.31*force,.011);
    hit(t,.18,290,110,.5*force,.01,1.2);
   }
   hit(.72/speed,.59,410,1890,.38,.22,.87);
   impact(1.08/speed,.87);
  }
 }
 function mount(player){
  const menu=document.querySelector("#fxMix");
  if(!menu)return;
  const [on,level,duck]=menu.querySelectorAll("input"),summary=menu.querySelector("summary");
  let ctx,master,voice,restore,fade,attenuated,initial;
  try{
   on.checked=localStorage.getItem("manorCast.sfx")!=="off";
   duck.checked=localStorage.getItem("manorCast.duck")!=="off";
   level.value=localStorage.getItem("manorCast.volume")??"32";
  }catch{}
  const amount=()=>on.checked?+level.value*.005:0;
  function unlock(){
   if(!window.AudioContext||!amount())return;
   try{
    if(!ctx){
     ctx=new AudioContext();
     master=ctx.createGain();master.gain.value=amount();master.connect(ctx.destination);
    }
    if(ctx.state==="suspended")ctx.resume().catch(()=>{});
   }catch{}
  }
  // Gain changes are confined to the app's own audio element. Never change
  // a shared track, the user's OS volume or the current mute/playback state.
  function ramp(to,duration,release){
   clearInterval(fade);
   const p=attenuated,begin=p.volume,start=performance.now();
   fade=setInterval(()=>{
    const k=Math.min(1,(performance.now()-start)/duration);
    p.volume=begin+(to-begin)*k;
    if(k===1){clearInterval(fade);if(release)attenuated=null;}
   },16);
  }
  function restoreAudio(immediate=false){
   clearTimeout(restore);
   if(!attenuated)return;
   if(!immediate){ramp(initial,270,true);return;}
   clearInterval(fade);attenuated.volume=initial;attenuated=null;
  }
  function stop(immediate=false){
   if(voice){
    const old=voice;voice=null;
    old.gain.setTargetAtTime(0,ctx.currentTime,.008);
    setTimeout(()=>old.disconnect(),65);
   }
   restoreAudio(immediate);
  }
  function play(kind,delay=0){
   stop();
   if(!amount()||!ctx||ctx.state==="closed")return;
   unlock();
   if(ctx.state!=="running"&&ctx.state!=="suspended")return;
   const bus=voice=ctx.createGain();
   bus.connect(master);
   const run=()=>{
    if(voice!==bus||ctx.state!=="running")return;
    render(ctx,bus,kind,ctx.currentTime+.012);
    const p=player();
    if(!duck.checked||!p||p.paused||p.muted)return;
    if(attenuated!==p){restoreAudio(true);attenuated=p;initial=p.volume;}
    ramp(initial*.79,85,false);
    restore=setTimeout(()=>restoreAudio(),{ban:660,pick:570,hunter:890,late:1230,glass:1000}[kind]);
   };
   if(delay)setTimeout(run,delay);
   else if(ctx.state==="running")run();
   else ctx.resume().then(run).catch(()=>{});
  }
  function refresh(){
   summary.textContent=amount()?"効果音 "+level.value+"%":"効果音 OFF";
   menu.querySelector("output").textContent=level.value+"%";
   if(!amount())stop();
   if(!duck.checked)restoreAudio();
   if(master)master.gain.setTargetAtTime(amount(),ctx.currentTime,.015);
  }
  refresh();
  menu.oninput=()=>{
   refresh();unlock();
   try{
    localStorage.setItem("manorCast.sfx",on.checked?"on":"off");
    localStorage.setItem("manorCast.duck",duck.checked?"on":"off");
    localStorage.setItem("manorCast.volume",level.value);
   }catch{}
  };
  const outside=e=>{if(!menu.contains(e.target))menu.open=false;unlock();};
  document.addEventListener("pointerdown",outside,true);
  document.addEventListener("keydown",unlock,true);
  document.addEventListener("click",unlock,true);
  return {play,stop,destroy(){
   stop(true);ctx?.close().catch(()=>{});
   document.removeEventListener("pointerdown",outside,true);
   document.removeEventListener("keydown",unlock,true);
   document.removeEventListener("click",unlock,true);
  }};
 }
 return {mount,render};
})();
