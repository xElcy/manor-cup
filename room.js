"use strict";
// Keys are only supplied in link fragments. The public API key grants no table access.
const Room=(()=>{
 const params=new URLSearchParams(location.search);
 const fragment=()=>location.hash.split("~")[1]||"";
 const ticket=fragment();
 const shared=!!ticket||params.has("view");
 const isShort=s=>/^[A-Za-z0-9_-]{22}$/.test(s||"");
 const compact=isShort(ticket);
 const [view,edit]=ticket.split(".");
 let sharedLinks;
 const valid=key=>/^[a-f0-9]{64}$/.test(key||"");
 const studio=params.get("view")==="cast"&&params.get("sync")==="1"&&compact;
 const wantsEdit=studio||!params.has("view")&&(compact||params.has("admin")&&valid(edit));
 const key=compact?ticket:wantsEdit?edit:view;
 const suffix=ticket?"~"+ticket:"";
 const {url,publishableKey}=window.manorConfig;
 let timer,fetching=false,denied=false,editor=false,online=false;
 const label=()=>!shared?"":denied?"リンク無効":!online?"再接続中":editor?"共同管理中":"観戦中";
 function castLink(mode){
  if(mode==="studio"){
   if(!editor||!sharedLinks)return "";
   const u=new URL(location.href);
   u.search="?view=cast&sync=1";
   u.hash="~"+sharedLinks[0];
   return u.href;
  }
  const code=sharedLinks?.[1] || (editor&&compact ? "" : view);
  if(!isShort(code)&&!valid(code))return "";
  const u=new URL(location.href);
  u.search="?view="+mode;
  u.hash="~"+code;
  return u.href;
 }
 function link(watch){
  if(!watch&&!editor)throw Error("管理リンクが必要です。");
  const u=new URL(location.href);
  if(sharedLinks){
   const code=sharedLinks[watch?1:0];
   if(u.origin==="https://xelcy.github.io"&&u.pathname.startsWith("/manor-cup/")){
    return u.origin+"/v/#"+code;
   }
   u.search="";
   u.hash="~"+code;
   return u.href;
  }
  if(compact)throw Error("リンクを取得できません。再読み込みしてください。");
  u.search=watch?"?view=1":"?admin=1";
  u.hash="home~"+(watch?view:ticket);
  return u.href;
 }
 function disconnected(invalid=false){
  online=false;
  if(invalid){
   denied=true;editor=false;admin=false;ready=false;
   clearTimeout(timer);
   if(Broadcast.active)return Broadcast.invalid();
   modal.close();
   $("#actions").innerHTML="";
   $("#hero").innerHTML="";
   $("#content").innerHTML='<section class="panel empty">リンクが無効です。主催者から受け取った最新のリンクを開いてください。</section>';
   $("#foot").textContent="";
  }else if(ready)render();
  else if(Broadcast.active)Broadcast.waiting();
  else $("#content").textContent="共有サーバーに再接続中です…";
 }
 async function rpc(seen,proposed=null){
  const ctrl=new AbortController(),deadline=setTimeout(()=>ctrl.abort(),12000);
  try{
   const res=await fetch(url+"/rest/v1/rpc/manor_sync",{
    method:"POST",cache:"no-store",referrerPolicy:"no-referrer",signal:ctrl.signal,
    headers:{apikey:publishableKey,"Content-Type":"application/json"},
    body:JSON.stringify({access_key:key,seen,proposed})
   });
   if(!res.ok)throw Error();
   const out=await res.json();
   if(!["ok","conflict","denied","invalid"].includes(out?.status))throw Error();
   return out;
  }catch{
   disconnected();
   throw Error("サーバーに接続できません。再接続後、保存結果を確認してください。");
  }finally{clearTimeout(deadline);}
 }
 function accept(out){
  if(denied)return;
  if(out.status==="denied"||Broadcast.active&&!!out.editor!==studio){disconnected(true);return;}
  if(out.editor&&wantsEdit&&Array.isArray(out.links)&&out.links.length===2&&out.links.every(isShort))sharedLinks=out.links;
  const refresh=!online||!ready;
  online=true;
  editor=out.editor===true&&wantsEdit;
  admin=editor;
  if(!ready||out.rev>state.rev){
   if(out.rev>0&&out.data?.rev!==out.rev)throw Error("保存内容を再確認してください。");
   receive(out.data||blank());
  }else if(refresh)render();
 }
 async function poll(){
  if(fetching||denied)return;
  clearTimeout(timer);
  fetching=true;
  try{accept(await rpc(ready?state.rev:-1));}
  catch{disconnected();}
  finally{
   fetching=false;
   if(!denied)timer=setTimeout(poll,document.hidden&&!Broadcast.active?20000:online?2000:5000);
  }
 }
 async function write(d,rev){
  if(!editor||denied)throw Error("管理用リンクを確認してください。");
  if(!online)throw Error("再接続してから保存してください。");
  const out=await rpc(rev,d);
  if(out.status==="invalid")throw Error("記録の形式または容量を確認してください。");
  if(out.status==="ok")return true;
  accept(out);
  if(denied)throw Error("管理リンクが無効です。");
  return false;
 }
 function init(){
  if(!compact&&(!valid(view)||ticket.split(".").length>2||edit!==undefined&&!valid(edit)))return disconnected(true);
  if(params.has("view")&&edit)return location.replace(Broadcast.active?castLink(params.get("view")):link(true));
  window.addEventListener("online",poll);
  window.addEventListener("offline",()=>disconnected());
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)poll();});
  return poll();
 }
 window.addEventListener("hashchange",()=>{if(fragment()!==ticket)location.reload();});
 return {shared,init,link,castLink,write,suffix,get online(){return online;},get label(){return label();}};
})();
