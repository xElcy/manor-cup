"use strict";
(()=>{
 const file=document.querySelector("#file"),bank=document.querySelector("#bank");
 const audio=document.querySelector("audio"),status=document.querySelector("#status");
 const scenes=[["lobby","待機・次戦予告",1],["map","マップ選択",4],["draft","キャラBAN・PICK",2],["area","エリア選択",3],["team","編成紹介",5]];
 let pack,url;
 function stop(){
  audio.pause();audio.hidden=true;
  if(url){URL.revokeObjectURL(url);url=null;}
 }
 function paint(){
  stop();
  bank.options[1].disabled=!pack;
  const horror=pack&&bank.value==="horror";
  document.querySelector("#scenes").replaceChildren(...scenes.map(([key,label,id],i)=>{
   const row=document.createElement("article");
   row.innerHTML='<b>0'+(i+1)+'</b><div>'+label+'<span>'+(horror?id+".mp3":"標準")+'</span></div><button>▶ 試聴</button>';
   const btn=row.querySelector("button");
   btn.setAttribute("aria-label",label+"を試聴");
   btn.onclick=()=>{
    stop();
    if(horror)url=URL.createObjectURL(new Blob([pack[key]],{type:"audio/mpeg"}));
    audio.src=url||"./audio/"+key+".mp3";audio.hidden=false;audio.volume=.22;
    audio.play().catch(()=>{status.textContent="この曲を再生できませんでした。";});
   };
   return row;
  }));
 }
 function choose(){
  CastMusic.select(bank.value==="horror");
  status.textContent=bank.selectedOptions[0].textContent+"を設定しました。古い配信画面は再読み込みしてください。";
  paint();
 }
 bank.onchange=choose;
 file.onchange=async()=>{
  if(!file.files.length)return;
  stop();bank.disabled=file.disabled=true;
  status.textContent="5曲を確認しています…";
  try{
   pack=await CastMusic.install(file.files[0]);
   bank.options[1].disabled=false;bank.value="horror";choose();
  }catch(e){status.textContent="読み込めませんでした。"+e.message;}
  finally{file.value="";bank.disabled=file.disabled=false;}
 };
 bank.disabled=file.disabled=true;
 CastMusic.store().then(saved=>{
  pack=saved;
  if(pack){
   bank.value=CastMusic.selected()?"horror":"standard";
   status.textContent="ホラーBGM 5曲を保存済みです。";
  }
 }).catch(()=>{status.textContent="このブラウザの保存領域を使用できません。";})
 .finally(()=>{paint();bank.disabled=file.disabled=false;});
})();
