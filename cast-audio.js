"use strict";
// Local Web Audio mix. Synthesize the opening glass fracture and provide
// fallback cues when a reveal starts before its sample has decoded.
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
  const [on,level,duck,music,volume]=menu.querySelectorAll("input");
  const ticks=menu.querySelector("#castTicks"),summary=menu.querySelector("summary");
  const [fxReadout,musicReadout]=menu.querySelectorAll("output");
  const bank=menu.querySelector("#castBank"),note=menu.querySelector("#castMixNote");
  let localPack;
  const tracks={6:"lobby",8:"map",2:"draft",7:"area",3:"team"};
  const next={lobby:"map",map:"draft",draft:"area",area:"team"};
  const clips={},requests=new Map(),placed=new Set();
  let ctx,master,bed,voice,track,current,desired,fade,restore,attenuated,initial;
  let lastTick="",lowest=Infinity,quietUntil=0,ducking=false,closed=false;
  try{
   const get=k=>localStorage.getItem("manorCast."+k);
   on.checked=get("sfx")!=="off";duck.checked=get("duck")!=="off";
   level.value=get("volume")??"32";
   music.checked=get("music")!=="off";volume.value=get("bgm")??"22";
   ticks.value=get("ticks")??"10";
  }catch{}
  const amount=()=>on.checked?+level.value*.005:0;
  const musicLevel=()=>music.checked?+volume.value*.01:0;
  const active=()=>amount()&&ctx?.state==="running"&&document.querySelector("#castStage.motionOn");
  function load(name,music=false){
   if(!name||requests.has(name))return;
   const local=name.startsWith("horror-");
   const data=local?Promise.resolve(localPack[name.slice(7)].slice(0)):
    fetch("./audio/"+name+(music?".mp3":".wav")).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();});
   const request=data
    .then(data=>ctx.decodeAudioData(data))
    .then(buffer=>{
     if(closed)return;
     clips[name]=buffer;
     if(name===desired)syncMusic();
    }).catch(()=>{
     requests.delete(name);
     if(name===desired&&local){
      bank.value="standard";syncMusic();
      note.textContent="音源を読めないため標準のBGMに戻しました。";
     }
    });
   requests.set(name,request);
  }
  function unlock(){
   if(closed||!window.AudioContext||!amount()&&!musicLevel())return;
   try{
    if(!ctx){
     ctx=new AudioContext();
     master=ctx.createGain();master.gain.value=amount();master.connect(ctx.destination);
     bed=ctx.createGain();bed.gain.value=musicLevel();bed.connect(ctx.destination);
     ctx.onstatechange=syncMusic;
     for(const n of ["ban","pick","hunter","place","land","tick","tock"])load(n);
     syncMusic();
    }
    if(ctx.state==="suspended")ctx.resume().catch(()=>{});
   }catch{}
  }
  // Only attenuate our own player. Preserve its initial volume across
  // overlapping sound effects, scene fades and replacement inputs.
  function release(){
   clearInterval(fade);
   if(attenuated)attenuated.volume=initial;
   attenuated=null;
  }
  function game(duration=260){
   const p=player();
   if(attenuated!==p)release();
   const factor=track ? 0 : ducking&&duck.checked ? .79 : 1;
   if(!p||factor===1&&!attenuated)return;
   if(!attenuated){attenuated=p;initial=p.volume;}
   clearInterval(fade);
   const begin=p.volume,start=performance.now(),target=initial*factor;
   if(!duration){p.volume=target;if(factor===1)release();return;}
   fade=setInterval(()=>{
    const k=Math.min(1,(performance.now()-start)/duration);
    p.volume=begin+(target-begin)*k;
    if(k===1){clearInterval(fade);if(factor===1)release();}
   },16);
  }
  function balance(){
   if(!ctx)return;
   const lower=ducking&&duck.checked;
   bed.gain.setTargetAtTime(musicLevel()*(lower ? .48 : 1),ctx.currentTime,lower ? .03 : .09);
  }
  function syncMusic(){
   if(!ctx||closed)return;
   const local=bank.value==="horror"&&localPack;
   const id=n=>n&&local?"horror-"+n:n;
   desired=musicLevel()?id(tracks[current]):null;
   if(desired)load(desired,true);
   if(track&&desired&&!clips[desired]&&ctx.state==="running"&&track.scene===current)return;
   const name=ctx.state==="running"&&clips[desired]?desired:null;
   if((track?.name??null)===name)return;
   const t=ctx.currentTime,duration=current===1 ? .24 : .52;
   if(track){
    track.gain.gain.cancelAndHoldAtTime(t);
    track.gain.gain.linearRampToValueAtTime(0,t+duration);
    track.src.stop(t+duration+.01);track=null;
   }
   if(name){
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=clips[name];src.loop=true;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(1,t+duration);
    src.connect(gain).connect(bed);src.start();
    track={src,gain,name,scene:current,started:t};load(id(next[tracks[current]]),true);
   }
   menu.dataset.track=name||"";
   game(duration*1000);
  }
  function scene(value){
   if(current===value)return;
   current=value;placed.clear();lastTick="";
   syncMusic();
  }
  function sample(name,out,when,gain=1,rate=1){
   const src=ctx.createBufferSource(),amp=ctx.createGain();
   src.buffer=clips[name];src.playbackRate.value=rate;amp.gain.value=gain;
   src.connect(amp).connect(out);src.start(when);
  }
  function stop(immediate=false){
   if(voice){
    const old=voice;voice=null;
    old.gain.setTargetAtTime(0,ctx.currentTime,.008);
    setTimeout(()=>old.disconnect(),65);
   }
   clearTimeout(restore);
   const restoreGain=ducking;ducking=false;balance();
   if(immediate)release();else if(restoreGain)game();
  }
  function play(kind,delay=0){
   stop();
   if(!amount()||!ctx||ctx.state==="closed")return;
   unlock();
   const bus=voice=ctx.createGain();
   bus.connect(master);
   const run=()=>{
    if(voice!==bus||ctx.state!=="running")return;
    const name=kind==="late"?"hunter":kind,t=ctx.currentTime+.012;
    if(clips[name])sample(name,bus,t,1,kind==="late" ? .65 : 1);
    else render(ctx,bus,kind,t);
    const duration={ban:820,pick:810,hunter:1250,late:1600,glass:1000}[kind];
    quietUntil=t+duration/1000;
    ducking=true;balance();
    if(!track)game(85);
    restore=setTimeout(()=>{ducking=false;balance();if(!track)game();},duration);
   };
   if(delay)setTimeout(run,delay);
   else if(ctx.state==="running")run();
   else ctx.resume().then(run).catch(()=>{});
  }
  function tick({index,waiting,seconds}){
   const key=index+"/"+waiting;
   if(lastTick!==key){lastTick=key;lowest=Infinity;}
   if(seconds>=lowest)return;
   lowest=seconds;
   if(!seconds||seconds>+ticks.value||!active()||ctx.currentTime<quietUntil)return;
   if(track?.name.startsWith("horror-")&&CastMusic.hasClock(track.name.slice(7),
     (ctx.currentTime-track.started)%track.src.buffer.duration))return;
   const name=seconds%2?"tick":"tock";
   if(clips[name])sample(name,master,ctx.currentTime,seconds<=3 ? .68 : .46);
  }
  function place(state,i,delay){
   const key=state+"/"+i;
   if(placed.has(key))return;
   placed.add(key);
   const name=state==="hunter"?"land":"place";
   if(!active()||!clips[name])return;
   const t=ctx.currentTime+delay/1000;
   quietUntil=t+.35;
   sample(name,master,t,name==="land"?1:.8);
  }
  function refresh(){
   summary.textContent=amount()?"効果音 "+level.value+"%":"効果音 OFF";
   fxReadout.textContent=level.value+"%";musicReadout.textContent=volume.value+"%";
   if(!amount())stop();
   if(master)master.gain.setTargetAtTime(amount(),ctx.currentTime,.015);
   balance();syncMusic();
   if(ducking&&!track)game();
  }
  function changeBank(){
   note.textContent=bank.value==="horror"?"曲に時計音がある区間は秒針を休止します。試合開始で共有音声に戻ります。":"試合開始でBGMから共有音声に戻ります。";
   syncMusic();
  }
  async function restoreBank(){
   try{
    const pack=await CastMusic.store();
    if(closed)return;
    localPack=pack;
    bank.options[1].disabled=!pack;
    bank.value=pack&&CastMusic.selected()?"horror":"standard";
    changeBank();
   }catch{note.textContent="端末の保存領域にアクセスできないため標準のBGMを使います。";}
  }
  const storage=e=>{if(e.key==="manorCast.bank")restoreBank();};
  window.addEventListener("storage",storage);
  bank.onchange=()=>{
   changeBank();
   try{CastMusic.select(bank.value==="horror");}catch{}
  };
  restoreBank();refresh();
  menu.oninput=()=>{
   refresh();unlock();
   try{
    const save=(k,v)=>localStorage.setItem("manorCast."+k,v);
    save("sfx",on.checked?"on":"off");save("duck",duck.checked?"on":"off");
    save("volume",level.value);save("music",music.checked?"on":"off");
    save("bgm",volume.value);save("ticks",ticks.value);
   }catch{}
  };
  const outside=e=>{if(!menu.contains(e.target))menu.open=false;unlock();};
  document.addEventListener("pointerdown",outside,true);
  document.addEventListener("keydown",unlock,true);
  document.addEventListener("click",unlock,true);
  return {play,stop,tick,place,scene,attach:()=>game(0),destroy(){
   closed=true;stop(true);ctx?.close().catch(()=>{});
   window.removeEventListener("storage",storage);
   document.removeEventListener("pointerdown",outside,true);
   document.removeEventListener("keydown",unlock,true);
   document.removeEventListener("click",unlock,true);
  }};
 }
 return {mount,render};
})();
