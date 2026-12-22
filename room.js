"use strict";
// PeerJS handles signaling. Only the organizer sends state, encrypted with
// a session key kept in the link fragment (never part of an HTTP request).
const Room=(()=>{
 const ticket=location.hash.split("~")[1]||"";
 const watching=!!ticket && new URLSearchParams(location.search).has("view");
 window.addEventListener("hashchange",()=>{
  if(new URLSearchParams(location.search).has("view") && (location.hash.split("~")[1]||"")!==ticket)location.reload();
 });
 const store="manor:live:"+location.pathname;
 const peers=new Set();
 let host, conn, secret, code="", status="", timer, retry, version=0;
 const bin=()=>crypto.getRandomValues(new Uint8Array(32));
 const toHex=a=>Array.from(a,n=>n.toString(16).padStart(2,"0")).join("");
 const valid=s=>/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(s);
 const importKey=s=>crypto.subtle.importKey("raw",Uint8Array.from(s.split(".")[1].match(/../g),x=>parseInt(x,16)),"AES-GCM",false,["encrypt","decrypt"]);
 function note(msg){
  status=msg;
  for(const el of document.querySelectorAll(".roomNote"))el.textContent=msg;
 }
 function tally(){note("配信中 · "+peers.size+"人視聴");}
 async function push(data,targets=[...peers]){
  if(!secret||!targets.length||watching)return;
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const raw=new TextEncoder().encode(JSON.stringify(data));
  const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv},secret,raw);
  for(const peer of targets)if(peer.open)peer.send({iv:iv.buffer,bytes});
 }
 function stop(){
  ++version;
  clearTimeout(timer);clearTimeout(retry);
  if(host)host.destroy();
  host=null;conn=null;secret=null;code="";
  peers.clear();note("");
  if(!watching)sessionStorage.removeItem(store);
 }
 async function start(value){
  stop();
  const v=version;
  try{
   if(!value)value=toHex(bin().slice(0,16))+"."+toHex(bin());
   if(!valid(value))return note("リンクが無効です");
   const key=await importKey(value);
   if(v!==version)return;
   secret=key; code=value;
   if(!watching)sessionStorage.setItem(store,value);
   const id="manor-"+value.split(".")[0];
   note(watching?"運営に接続中":"配信を準備中");
   const p=host=new Peer(watching?undefined:id,{secure:true,debug:0});
   const renew=()=>{
    if(v!==version)return;
    note(watching?"運営に再接続中":"配信に再接続中");
    clearTimeout(retry);retry=setTimeout(()=>{if(v===version)start(value);},6000);
   };
   timer=setTimeout(renew,18000);
   p.on("error",err=>{
    if(v!==version)return;
    if(!watching && err.type==="unavailable-id"){
      clearTimeout(timer);note("接続待ち · 別タブの配信を確認");retry=setTimeout(()=>{if(v===version)start(value);},12000);
    }else if(!watching && err.type==="webrtc")note("一部の観戦者と接続できません");
    else renew();
   });
   p.on("disconnected",()=>{
    if(v!==version)return;
    if(!p.destroyed){note("通信を再開中");try{p.reconnect();}catch{renew();}}
   });
   p.on("connection",peer=>{
    if(watching||v!==version){peer.close();return;}
    peer.on("open",()=>{
      if(v!==version)return;
      peers.add(peer);tally();push(state,[peer]);
    });
    peer.on("close",()=>{if(v===version){peers.delete(peer);tally();}});
    peer.on("error",()=>{if(v===version){peers.delete(peer);tally();}});
    // Spectator data is never applied to the organizer's board.
   });
   p.on("open",()=>{
    if(v!==version)return;
    clearTimeout(retry);
    if(!watching){clearTimeout(timer);tally();return;}
    if(conn?.open){note("観戦中 · 自動更新");return;}
    const c=conn=p.connect(id,{reliable:true});
    c.on("close",renew);
    c.on("error",renew);
    c.on("data",async packet=>{
     if(v!==version)return;
     try{
      const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:packet.iv},key,packet.bytes);
      const snapshot=JSON.parse(new TextDecoder().decode(data));
      if(v!==version)return;
      clearTimeout(timer);clearTimeout(retry);
      note("観戦中 · 自動更新");
      if(snapshot.rev>=state.rev)receive(snapshot);
     }catch{note("観戦リンクを確認してください");}
    });
   });
  }catch{note("接続できません。HTTPSとブラウザを確認してください");}
 }
 function link(view){
  const u=new URL(location.href);
  u.search=view?"?view=1":"?admin=1";
  u.hash="home"+(view&&(watching||code)?"~"+(watching?ticket:code):"");
  return u.href;
 }
 function init(){
  if(watching)return start(ticket);
  if(!viewOnly && sessionStorage.getItem(store))return start(sessionStorage.getItem(store));
 }
 return {init,watching,push,start,stop,link,get live(){return !!code;},get label(){return status;},get suffix(){return watching&&valid(ticket)?"~"+ticket:"";}};
})();
