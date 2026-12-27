"use strict";
// The file contains only lengths and five audio payloads. No URLs or markup.
const CastMusic=(()=>{
 const names=["lobby","map","draft","area","team"];
 const key="manorCast.bank";
 const selected=()=>{try{return localStorage.getItem(key)==="horror";}catch{return false;}};
 function select(use){
  localStorage.setItem(key,use?"horror":"standard");
 }
 function store(pack){
  return new Promise((resolve,reject)=>{
   const open=indexedDB.open("manor-cast-music",1);
   open.onupgradeneeded=()=>open.result.createObjectStore("banks");
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result;
    const tx=db.transaction("banks",pack?"readwrite":"readonly");
    const banks=tx.objectStore("banks");
    const req=pack?banks.put(pack,"horror"):banks.get("horror");
    tx.oncomplete=()=>{db.close();resolve(req.result);};
    tx.onabort=()=>{db.close();reject(tx.error);};
   };
  });
 }
 async function install(file){
  if(!file||file.size>32000000)throw Error("5曲入りの .manorbgm ファイルを選んでください。");
  const header=/^MANORBGM1\n(\d{1,8}(?:,\d{1,8}){4})\n/.exec(await file.slice(0,96).text());
  if(!header)throw Error("ファイル形式を確認してください。");
  const sizes=header[1].split(",").map(Number);
  let cursor=header[0].length;
  if(sizes.some(s=>s<1000)||sizes.reduce((a,b)=>a+b,cursor)!==file.size)throw Error("音源ファイルが不完全です。");
  const pack={},decoder=new OfflineAudioContext(2,1,44100);
  for(const [i,name] of names.entries()){
   const bytes=await file.slice(cursor,cursor+sizes[i]).arrayBuffer();
   cursor+=sizes[i];
   const buffer=await decoder.decodeAudioData(bytes.slice(0));
   if(buffer.duration<1||buffer.duration>180)throw Error("曲の長さを確認してください。");
   pack[name]=bytes;
  }
  await store(pack);
  select(true);
  return pack;
 }
 function hasClock(name,time){
  // The draft track has its own mechanical pulse. The area track has a
  // short clock break about 20 seconds into each edited loop.
  return name==="draft"||name==="area"&&time>=19.6&&time<22.7;
 }
 return {store,selected,select,install,hasClock};
})();
