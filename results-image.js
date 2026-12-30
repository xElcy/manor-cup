"use strict";
// Use the same standings as the live board. Never include player or room data.
const ResultsImage=(()=>{
 const gold="#ebcb98", white="#fff8ed", dim="#c1bfc6", edge="#4c4340";
 const teamColor=["#a1d3ff","#ffa9a6"];
 const serif='Georgia,"Yu Mincho","Hiragino Mincho ProN",serif';
 const sans='Arial,"Yu Gothic UI","Hiragino Sans",sans-serif';
 const pageSize=10;
 const day=m=>m.date.replaceAll("-",".");
 const safe=s=>s.replace(/[\\/:*?"<>|\x00-\x1f]/g,"_");
 function render({title,art},img,matches,index,page){
  const all=index===-1, begin=page*pageSize;
  const m=matches[index], r=all?null:Score.result(m);
  const rows=all?matches.slice(begin,begin+pageSize):r.rows;
  const canvas=document.createElement("canvas");
  const W=canvas.width=1200, H=canvas.height=(all?354:708)+rows.length*(all?176:126);
  const c=canvas.getContext("2d");
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const line=(y,color=edge)=>rect(64,y,W-128,2,color);
  const tint=(x,y,stops)=>{
   const g=c.createLinearGradient(0,0,x,y);
   for(const [pos,color] of stops)g.addColorStop(pos,color);
   return g;
  };
  function write(value,x,y,size,color=white,align="center",width=W-140,font=sans,bold=true){
   const s=String(value);
   c.textAlign=align;c.textBaseline="middle";c.fillStyle=color;
   const setFont=n=>c.font=(bold?"bold ":"")+n+"px "+font;
   setFont(size);
   const length=c.measureText(s).width;
   if(length>width)setFont(Math.max(19,Math.floor(size*width/length)));
   c.fillText(s,x,y,width);
  }
  function score(values,x,y,size,gap=58){
   if(!values){write("—",x,y,30,"#898892");return;}
   write(values[0],x-gap,y,size,teamColor[0],"center",gap*1.35);
   write(":",x,y-2,size*.77,gold);
   write(values[1],x+gap,y,size,teamColor[1],"center",gap*1.35);
  }
  rect(0,0,W,H,"#111219");
  rect(0,0,W,270,tint(W,270,[[0,"#14151d"],[.72,"#3a3341"],[1,"#1c283d"]]));
  if(img){
   const h=img.naturalHeight*W/img.naturalWidth;
   const focus=[0,.17,.17,.39,.32,.39,.44,.32,.39,.51][art];
   c.save();c.beginPath();c.rect(0,0,W,270);c.clip();
   if([4,7].includes(art)){c.translate(W,0);c.scale(-1,1);}
   c.drawImage(img,0,(270-h)*focus,W,h);
   c.restore();
  }
  rect(0,0,W,270,tint(W,0,[[0,"#0c0c13fa"],[.43,"#101018dd"],[.76,"#10101828"],[1,"#10101842"]]));
  rect(0,0,W,270,tint(0,270,[[0,"#11121925"],[.65,"#11121920"],[1,"#111219"]]));
  write(all?"IDENTITY V    /    MATCH HISTORY":"IDENTITY V    /    MATCH RESULT",68,69,24,gold,"left",760,serif);
  write(title,64,140,62,white,"left",795,serif);
  const meta=all?"全対戦一覧　／　"+matches.length+" 対戦"+(matches.length>pageSize?"　 •　"+(page+1)+" / "+Math.ceil(matches.length/pageSize):"")
   :day(m)+"　／　第"+(index+1)+"対戦　／　"+Score.format(m);
  write(meta,68,211,30,dim,"left");
  line(258,"#907752");
  if(all){
   rows.forEach((match,j)=>{
    const a=Score.result(match),y=260+j*176;
    rect(64,y,1072,174,j%2?"#191a22":"#15161e");
    write("第"+(begin+j+1)+"対戦　／　"+day(match)+"　／　"+Score.format(match),88,y+34,24,dim,"left",580);
    const result=a.done?a.winner<0?"引き分け":match.teams[a.winner]+" の勝利"+(a.wins[0]===a.wins[1]?"（"+a.reason+"）":""):a.status;
    write(result,1112,y+34,26,gold,"right",440);
    for(const t of [0,1])write(match.teams[t],t?1112:88,y+99,42,teamColor[t],t?"right":"left",375,serif);
    score(Score.cumulative(match)?a.total:a.wins,600,y+76,59,51);
    write(Score.cumulative(match)?Score.goalLabel(match):"合計　"+a.total.join(" : ")+" 点",600,y+140,25,dim,"center",295);
    line(y+174);
   });
  }else{
   rect(64,260,1072,204,tint(W,0,[[0,"#1b2a3c"],[.5,"#171820"],[1,"#382128"]]));
   for(const t of [0,1]){
    const x=t?910:290;
    write("TEAM  "+(t?"B":"A"),x,306,26,teamColor[t],"center",340,serif);
    write(m.teams[t],x,369,49,white,"center",386,serif);
    write("合計  "+r.total[t]+" 点",x,428,30,teamColor[t]);
   }
   write(Score.cumulative(m)?"累計得点":"勝利セット数",600,310,23,dim);
   score(Score.cumulative(m)?r.total:r.wins,600,390,99,62);
   rect(64,464,1072,71,"#2b2420");
   const verdict=r.done?r.winner<0?"引き分け":m.teams[r.winner]+" の勝利　／　"+r.reason:Score.cumulative(m)?Score.goalLabel(m):r.status;
   write(verdict,600,499,33,gold);
   const cols=[134,347,601,811,1028];
   (m.fixed?["試合","マップ","獲得点","試合結果","累計"]:["セット","マップ","前半","後半","合計"]).forEach((s,j)=>write(s,cols[j],577,26,dim));
   line(612);
   rows.forEach((row,i)=>{
    const set=m.sets[i],y=614+126*i, has=row.halves.some(Boolean);
    if(i%2===0)rect(64,y,1072,124,"#191a22");
    write(i===m.bo?"延長":pad(i+1),cols[0],y+61,38,gold,"center",125,serif);
    write(set?.map||(row.status==="実施なし"?"—":"マップ未定"),cols[1],y+61,31,white,"center",255);
    row.halves.forEach((vals,k)=>{
     const x=cols[k+2];
     score(vals,x,y+(vals?41:61),39,43);
     if(vals){
      const chairs=m.rules?.scoring==="chairs",direct=m.rules?.scoring==="direct";
      const t=Number(set.first!==k)^Number(chairs);
      const label=chairs?set.halves[k]+"回吊り":set.halves[k]+"人脱出";
      write(direct?"直接入力":(t?"B":"A")+"  "+label,x,y+91,23,direct?dim:teamColor[t]);
     }
    });
    score(has?(m.fixed?row.cumulative:row.pts):null,cols[4],m.fixed?y+61:y+41,42,45);
    const diff=row.pts[0]-row.pts[1];
    const label=row.status==="終了"?(diff===0?"引き分け":(diff>0?"A":"B")+" 勝利"):row.status;
    write(label,cols[m.fixed?3:4],m.fixed?y+61:y+91,23,row.status==="終了"&&diff?gold:dim);
    line(y+124);
   });
  }
  const footer=all?"中央は通常戦の勝利セット数または固定戦の累計得点":"得点は左が A、右が B　／　"+(Score.manual(m.rules)?Score.label(m.rules):"脱出人数はサバイバー側");
  write(footer,66,H-53,23,dim,"left",880,sans,false);
  write("荘園記録室",1134,H-53,23,gold,"right",200,serif);
  c.strokeStyle="#ab8e61";c.lineWidth=2;c.strokeRect(18,18,W-36,H-36);
  return canvas.toDataURL("image/png");
 }
 function open(){
  const matches=state.matches;
  if(!matches.length)return toast("先に対戦を作成してください。");
  const f=new FormData(modal.querySelector("form"));
  const base=formBase;
  const draft={title:f.get("title"),art:Number(f.get("art")),historyArt:Number(f.get("historyArt")),rulesArt:Number(f.get("rulesArt"))};
  const settingsForImage={...draft,title:draft.title.trim()||state.title};
  let page=0,index=selected??matches.length-1,img=null;
  const choices=matches.map((m,i)=>`<option value="${i}" ${i===index?"selected":""}>第${i+1}対戦　${esc(m.teams.join(" vs "))}　${day(m)}</option>`).reverse().join("");
  dialog("結果を画像で保存",`<div class="imageExport">
    <label>出力する記録<select id="imageMatch">${choices}<option value="-1">全対戦一覧（${matches.length}対戦）</option></select></label>
    <div id="imagePages" class="tools"></div>
    <p id="imageInfo" role="status">画像を準備中…</p>
    <img id="imagePreview" alt="保存する対戦結果のプレビュー" hidden>
   </div>`);
  const form=modal.querySelector("form");
  form.insertAdjacentHTML("beforeend",`<div class="buttons"><button type="button" class="outline" id="imageBack">設定に戻る</button><a class="gold" id="imageSave" hidden>PNGを保存</a></div>`);
  const chooser=$("#imageMatch"),pages=$("#imagePages"),output=$("#imagePreview"),save=$("#imageSave"),info=$("#imageInfo");
  function draw(){
   if(!form.isConnected||!modal.open)return;
   const all=index===-1,m=matches[index],n=Math.ceil(matches.length/pageSize);
   pages.innerHTML=all&&n>1?`<button type="button" class="outline" data-page="-1" ${page?"":"disabled"}>前へ</button><span>${page+1} / ${n} ページ</span><button type="button" class="outline" data-page="1" ${page<n-1?"":"disabled"}>次へ</button>`:"";
   const short=s=>Array.from(s).slice(0,16).join("");
   const filename=all?"全対戦一覧"+(n>1?"-"+(page+1):""):m.date+"-第"+(index+1)+"対戦-"+m.teams.map(short).join("-vs-");
   let url;
   try{url=render(settingsForImage,img,matches,index,page);}
   catch{
    try{url=render(settingsForImage,null,matches,index,page);}
    catch{info.textContent="画像を作成できませんでした。ページを再読み込みしてください。";output.hidden=save.hidden=true;save.removeAttribute("href");return;}
   }
   save.download=safe(short(settingsForImage.title)+"-"+filename)+".png";
   output.src=save.href=url;
   output.hidden=save.hidden=false;
   info.textContent=(all&&n>1?"表示中のページを保存します。":"")+"スマホでは画像の長押しでも保存できます。";
  }
  $("#imageBack").onclick=()=>settings(draft,base);
  let ready=false;
  chooser.onchange=()=>{index=Number(chooser.value);page=0;if(ready)draw();};
  pages.onclick=e=>{
   const b=e.target.closest("[data-page]");
   if(b&&!b.disabled){page+=Number(b.dataset.page);draw();}
  };
  const art=new Image();
  const finish=()=>{if(!ready){ready=true;draw();}};
  if(location.protocol==="file:"){finish();return;}
  art.onload=()=>{img=art;finish();};
  art.onerror=finish;
  art.src=artUrl(draft.art);
  setTimeout(finish,4500);
 }
 return {open};
})();
