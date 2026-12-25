"use strict";
// Private to this tab. Recognition never writes to Room or the match record.
const Analysis=(()=>{
 let video,draw,scan,frame,context,screen,auto=false,timer,misses=0,previous="",track=Vision.tracker();
 let draft,areaPicks=[],images=new Map(),scene=0,phase="",overrides={},history=[],message="",generation=0;
 const reports=[];
 let groups=[[],[]],group=0;
 const labels=["サバイバー 1","サバイバー 2","サバイバー 3","サバイバー 4","ハンター"];
 const heads=[
  ["残り暗号機数","板の破壊数","命中回数","恐怖の一撃回数","ダウン回数"],
  ["解読進捗 (%)","板命中回数","援助回数","治療回数","牽制 (秒)"]
 ];
 function reset(){
  draft=null;areaPicks=[];images.clear();scene=0;overrides={};history=[];phase="";
  misses=0;previous="";track=Vision.tracker();generation++;
 }
 function decorate(f,id){
  if(context!==id){
   if(context?.split("/")[0]!==id.split("/")[0]){groups=[[],[]];group=0;}
   reset();context=id;frame=f;
   if(screen?.open&&$("#localPrior"))priorControls();
  }
  frame=f;
  const localPrior=f.m?.bp?[]:groups[group];
  if(!draft&&!areaPicks.length&&!Object.keys(overrides).length&&!localPrior.length)return f;
  // Area order can change after picks. Only fill unresolved slots with unassigned names.
  const picks=labels.map((_,i)=>overrides["p"+i]??(f.players[i]?.char||draft?.picks[i]||""));
  const remaining=areaPicks.filter(name=>name&&!picks.includes(name));
  const map=overrides.map||f.map||draft?.map||"";
  const players=labels.map((_,i)=>{
   const char=picks[i]||(i<4&&remaining.shift())||"";
   const saved=f.players.find(p=>p?.char&&p.char===char);
   return {char,name:saved?.name,persona:overrides["a"+i],symbol:images.get(char)};
  });
  const bans=f.bans.map((a,j)=>{
   const found=draft?.bans[j]||[];
   const size=Math.max(a.length,found.length,f.round[j?"hunter":"survivor"]||0,overrides["size"+j]||0);
   return Array.from({length:size},(_,k)=>overrides["b"+j+"-"+k]??(a[k]||found[k]||""));
  });
  return {...f,map,players,bans,localPrior,phase:phase||f.phase,last:phase?"":f.last,n:phase?null:f.n,scene};
 }
 function badge(p){
  if(p?.persona)return '<span class="talentText">'+esc(p.persona)+'</span>';
  return typeof p?.symbol==="string"&&/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(p.symbol)?'<span class="talentIcon" role="img" aria-label="エリア選択の人格" style="background-image:url('+p.symbol+')"></span>':"";
 }
 function crop(canvas,box){
  const c=document.createElement("canvas");c.width=54;c.height=108;
  c.getContext("2d").drawImage(canvas,box.x,box.y,box.w,box.h,0,0,54,108);
  return c.toDataURL();
 }
 function capture(src){
  const w=src.videoWidth||src.width,h=src.videoHeight||src.height;
  if(!w||!h)throw Error("映像が届いていません。先に観戦ウィンドウを選んでください。");
  const c=document.createElement("canvas"),ratio=Math.min(1,2048/w,1400/h);
  c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
  const ctx=c.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(src,0,0,c.width,c.height);
  return {canvas:c,pixels:ctx.getImageData(0,0,c.width,c.height)};
 }
 function inspect(src,live=false){
  const {canvas,pixels}=capture(src);
  scan??=Vision.reader(Catalog);
  let res=scan(pixels,draft?.refs,!live);
  if(!res){
   if(live)track.pause();
   if(live&&++misses>=3&&scene===2&&(phase==="エリア選択"||draft?.picks.every(Boolean))){
    scene=1;phase="試合中";draw();
   }
   message=live?(scene===1?"試合表示中":"BAN・PICK／エリア選択の映像を待っています"):"枠を検出できません。上下左右が切れていない画像を選んでください。";
   return false;
  }
  misses=0;
  if(live){
   res=track(res);
   if(!res){message="候補を照合中…";return false;}
  }
  const key=JSON.stringify([res.kind,res.picks,res.bans,res.map,res.phase,res.conflicts,res.icons?.map(o=>o.name)]);
  const waiting=res.kind==="draft"?res.picks.flatMap((name,j)=>!name&&!res.empty[j]?[j===4?"H":"S"+(j+1)]:[]):[];
  for(const key of Object.keys(res.conflicts||{})){
   if(key.startsWith("b")&&!overrides[key])waiting.push((key[1]==="0"?"サバイバー":"ハンター")+"BAN "+(+key.slice(3)+1));
  }
  const status=waiting.length?"　要確認　"+waiting.join("・"):"　解析中";
  if(live&&previous===key&&scene===2){message=phase+status;return true;}
  if(res.kind==="draft"){
   if(areaPicks.length||scene===1)reset();
   const changes=[];
   for(const [j,row] of res.bans.entries())row.forEach((v,k)=>{
    if(v&&v!==draft?.bans[j]?.[k])changes.push("BAN "+v);
   });
   res.picks.forEach((v,k)=>{if(v&&v!==draft?.picks[k])changes.push("PICK "+v);});
   if(changes.length){history.push(changes.join(" ・ "));if(history.length>60)history.shift();}
   draft=res;phase=res.phase;
  }else{
   areaPicks=res.icons.map(o=>o.name);
   res.icons.forEach(box=>{
    if(box.name&&areaPicks.filter(x=>x===box.name).length===1)images.set(box.name,crop(canvas,box));
   });
   phase="エリア選択";
  }
  previous=key;scene=2;
  message=phase+(live?status:"　配信画面に反映しました。");
  draw();return true;
 }
 function refresh(){
  if(!screen?.open)return;
  if(screen.querySelector("#readStatus")){
   $("#readStatus").textContent=message;
   if(!screen.querySelector("#adjust")?.contains(document.activeElement))adjust();
  }
 }
 function enable(flag){
  auto=flag;clearInterval(timer);previous="";track=Vision.tracker();
  $("#scanOpen").textContent=flag?"自動解析中":"映像解析";
  $("#scanOpen").classList.toggle("reading",flag);
  $("#scanOpen").title="";
  if(flag)timer=setInterval(()=>{
   if(!video?.isConnected){clearInterval(timer);return;}
   if(!video.videoWidth||video.readyState<2){
    $("#scanOpen").textContent="映像待ち";track.pause();return;
   }
   if(screen?.querySelector("#scanFiles")?.disabled)return;
   const before=previous,was=message;
   try{inspect(video,true);}catch{message="映像を読み取れませんでした。";}
   if(before!==previous||was!==message||misses===3||(!misses&&$("#scanOpen").textContent==="映像待ち")){
    $("#scanOpen").textContent=misses>=3&&scene!==1?"映像待ち":message.includes("要確認")?"解析・要確認":"自動解析中";
    $("#scanOpen").title=message;
    refresh();
   }
  },1100);
 }
 function dialog(title,body){
  screen=document.createElement("dialog");screen.className="analysisPanel";
  screen.setAttribute("aria-label",title);
  screen.innerHTML='<div class="analysisHead"><h2>'+title+'</h2><button class="outline" id="analysisClose">閉じる</button></div>'+body;
  document.body.append(screen);
  const d=screen;
  d.onclose=()=>d.remove();
  $("#analysisClose").onclick=()=>d.close();
  d.showModal();
 }
 function sourceControls(multiple){
  return '<div class="analysisTools">'+(video?'<button class="gold" id="fromVideo">今の映像を読む</button>':"")+
   '<button class="outline" id="fromImage">画像を選ぶ'+(multiple?"（複数可）":"")+'</button><input id="scanFiles" type="file" accept="image/png,image/jpeg,image/webp" hidden '+(multiple?"multiple":"")+'></div>';
 }
 function sources(fn,done){
  const d=screen,files=$("#scanFiles");
  const error=msg=>d.querySelector(".readMessage").textContent=msg;
  if(video)$("#fromVideo").onclick=()=>{try{done(+fn(video),1);}catch(e){error(e.message);}};
  $("#fromImage").onclick=()=>files.click();
  files.onchange=async()=>{
   const list=Array.from(files.files).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
   files.value="";files.disabled=true;
   let read=0,rev=generation;
   const stale=()=>!d.open||(d.querySelector("#adjust")&&generation!==rev);
   try{
    for(const file of list){
     if(stale())return;
     error("画像を読み取り中…");
     let bitmap;
     try{
      bitmap=await createImageBitmap(file);
      if(stale())return;
      read+=Number(fn(bitmap));rev=generation;
     }catch{error("画像を読み取れませんでした。");}
     finally{bitmap?.close();}
    }
    if(d.open)done(read,list.length);
   }finally{files.disabled=false;}
  };
 }
 function adjust(){
  const panel=$("#adjust");
  const view=decorate(frame,context);
  const f={...view,players:labels.map((_,i)=>view.players[i]||{})};
  const open=panel.querySelector("details")?.open;
  function choice(id,items,detected,saved){
   const clash=draft?.conflicts?.[id];

   return '<select aria-label="'+esc(id==='map'?'マップ':id.startsWith("b")?'BAN':'PICK')+'" data-field="'+id+'"><option value="">'+esc(saved?'管理入力　'+saved:detected?'自動　'+detected:'未検出')+'</option>'+
    items.map(o=>'<option '+(o.name===overrides[id]?'selected':'')+'>'+esc(o.name)+'</option>').join("")+'</select>'+
    (clash&&!overrides[id]?'<small>要確認　画像 '+esc(clash.face)+' ／ 文字 '+esc(clash.text)+'</small>':"")+
    (saved&&detected&&saved!==detected?'<small>映像では '+esc(detected)+'</small>':"");
  }
  const role=j=>j?Catalog.hunter:Catalog.survivor;
  const need=[];
  if(f.players.some((p,i)=>p.char&&f.players.slice(0,i).some(o=>o.char===p.char)))need.push("PICKの重複");
  if(f.players.some((p,i)=>p.char&&f.bans[+(i===4)].includes(p.char)))need.push("BANとPICKの重複");
  if(!f.m||f.sv==null)need.push("チームと陣営");
  if(!f.map)need.push("マップ");
  if(f.players.filter(p=>p.char).length<5)need.push("未検出のPICK");
  if(f.bans.some(a=>a.includes("")))need.push("空きBAN枠");
  panel.innerHTML='<p class="readSummary">'+(need.length?"未確定　"+need.join(" ／ "):"マップ・編成・BAN枠を確認してください")+'</p>'+
   '<div class="readLine"><b>マップ</b><div>'+choice("map",Catalog.map,draft?.map,frame.map)+'</div></div>'+
   labels.map((name,i)=>'<div class="readLine"><b>'+name+'</b><div>'+choice("p"+i,role(i===4),draft?.picks[i]||(overrides["p"+i]?"":f.players[i].char),frame.players[i]?.char)+'</div><div class="iconField">'+
    badge({symbol:f.players[i].symbol})+'<input aria-label="'+name+'の人格" data-field="a'+i+'" value="'+esc(overrides["a"+i])+'" maxlength="18" placeholder="'+(f.players[i].symbol?'人格を上書き':'人格（任意）')+'"></div></div>').join("")+
   f.bans.map((row,j)=>'<div class="readBans"><b>'+(j?"ハンター":"サバイバー")+' BAN</b>'+row.map((v,k)=>'<div>'+choice("b"+j+"-"+k,role(j),draft?.bans[j][k],frame.bans[j][k])+'</div>').join("")+(row.length<10?'<button class="text" data-more="'+j+'">＋ 枠を追加</button>':"")+'</div>').join("")+
   (history.length?'<details '+(open?'open':'')+'><summary>読み取り順（同時に映ったものは同じ行）</summary><ol>'+history.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ol></details>':"");
  panel.oninput=e=>{
   const key=e.target.dataset.field;if(!key)return;
   if(e.target.value)overrides[key]=e.target.value;else delete overrides[key];
   draw();
  };
  panel.onchange=e=>{if(e.target.tagName==="SELECT")adjust();};
  panel.onclick=e=>{
   const j=e.target.dataset.more;
   if(j!=null){overrides["size"+j]=f.bans[j].length+1;adjust();draw();}
  };
 }
 // A stand-alone video has no reliable team IDs. Keep the two ways
 // of assigning sides separate, and never infer a ban from a hover.
 function priorControls(){
  const el=$("#localPrior");
  if(!el)return;
  if(frame.m?.bp){
   el.onclick=el.onchange=null;
   el.innerHTML="<p>グローバルBANは管理画面のルールと過去の確定PICKから、現在の陣営に合わせて表示します。</p>";
   return;
  }
  const rows=groups[group];
  const options=(items,value)=>'<option value="">未登録</option>'+items.map(c=>'<option '+(c.name===value?'selected':'')+'>'+esc(c.name)+'</option>').join("");
  el.innerHTML='<p>対戦に連動していないため、過去のPICKをこのタブだけに登録できます。サバイバー側のチームで履歴を切り替えてください。</p>'+
   '<label>サバイバー側 <select id="priorTeam"><option value="0">チーム A</option><option value="1">チーム B</option></select></label>'+
   rows.map(({set,chars},j)=>'<div class="priorFields"><b>S'+set+'</b>'+labels.map((label,k)=>
    '<select aria-label="S'+set+' '+label+'" data-row="'+j+'" data-col="'+k+'">'+options(k===4?Catalog.hunter:Catalog.survivor,chars[k])+'</select>').join("")+
    '<button class="text" data-remove="'+j+'">削除</button></div>').join("")+
   (rows.length<9?'<div class="analysisTools"><button class="outline" id="addPrior">空のセットを追加</button><button class="outline" id="copyPrior">今のPICKを追加</button></div>':"")+
   '<p>左上にサバイバー4人、右上にハンター1人が出ます。鍵は未登録です。読み取りのリセット後も履歴は残ります。</p>';
  $("#priorTeam").value=group;
  el.onchange=e=>{
   const {row,col}=e.target.dataset;
   if(row!=null)rows[row].chars[col]=e.target.value;
   else if(e.target.id==="priorTeam"){group=Number(e.target.value);priorControls();}
   draw();
  };
  el.onclick=e=>{
   const remove=e.target.dataset.remove;
   if(remove!=null)rows.splice(+remove,1);
   else if(["addPrior","copyPrior"].includes(e.target.id)){
    const players=decorate(frame,context).players;
    const set=Array.from({length:9},(_,i)=>i+1).find(n=>!rows.some(r=>r.set===n));
    if(!set)return;
    rows.push({set,chars:labels.map((_,i)=>e.target.id==="copyPrior"?players[i]?.char||"":"")});
    rows.sort((a,b)=>a.set-b.set);
   }else return;
   priorControls();draw();
  };
 }
 function settings(){
  dialog("BAN・PICK 映像解析",'<label class="scanToggle"><input type="checkbox" id="autoScan" '+(auto?"checked":"")+'> 観戦映像を自動で読む</label>'+
   '<p>画面を選び、レイアウトを「自動」にすると、BAN・PICKから試合表示へ切り替わります。画像はファイル名順で読み取ります。別の試合を読む前にリセットしてください。</p>'+
   sourceControls(true)+'<p class="readMessage" id="readStatus" role="status"></p><details class="priorControls"><summary>グローバルBANの履歴</summary><div id="localPrior"></div></details><div id="adjust"></div>'+
   '<p>チーム・陣営とマップBANは管理画面で設定します。大会記録に残す進行と結果も管理画面で確定してください。配信では自動解析より管理入力、管理入力よりこの画面での修正を優先します。</p>'+
   '<p>人格はエリア選択でキャラと一致したアイコンを表示します。ハンターや映らない人格、選手名の表示は任意です。画像と修正はこのタブ内だけで扱います。</p>'+
   '<button id="clearScan" class="outline">読み取りと修正をリセット</button>');
  priorControls();
  $("#autoScan").onchange=e=>{enable(e.target.checked);message=auto?"映像を待っています。":"自動解析を止めました。表示は維持します。";refresh();};
  $("#clearScan").onclick=()=>{reset();draw();message="リセットしました。";refresh();};
  sources(src=>inspect(src),(n,m)=>{message=n+" / "+m+" 枚を認識　"+message;refresh();});
  refresh();
 }

 function analysis(){
  dialog("試合後分析",'<p>脱出状況・演繹点の画面、または「データ」の表を読み込めます。画像ごとに別の記録を作り、このタブを閉じるまで保持します。</p>'+
   sourceControls(true)+'<p class="readMessage" role="status">勝敗の文字だけでは脱出人数を決められません。数値の出た画面を使ってください。</p>'+
   '<div id="reportBody"></div>');
  function read(src){
   const {canvas,pixels}=capture(src),data=Vision.result(pixels);
   if(!data)return false;
   const preview=document.createElement("canvas");preview.width=960;preview.height=Math.round(960*canvas.height/canvas.width);
   preview.getContext("2d").drawImage(canvas,0,0,preview.width,preview.height);
   reports.push({...data,preview});
   return true;
  }
  sources(read,(n,m)=>{
   screen.querySelector(".readMessage").textContent=n+" / "+m+" 枚を認識　"+(n===m?"元画像と照合し、誤読は表で修正してください。":"読めない画像は追加していません。ゲーム画面全体が映った画像を使ってください。");
   show(reports.length-1);
  });
  function show(j){
   const data=reports[j],body=$("#reportBody");
   if(!data){body.innerHTML="";return;}
   const summary=data.kind==="summary",rows=data.rows;
   const titles=(i)=>summary?["結果","演繹点"]:heads[+!!i];
   function field(i,k,v){
    const attr=' data-i="'+i+'" data-k="'+k+'" aria-label="'+(i?"S"+i:"H")+' '+titles(i)[k]+'"';
    if(summary&&!k)return i?'<select'+attr+'>'+["","脱出","行方不明"].map(s=>'<option value="'+s+'" '+(v===s?'selected':'')+'>'+(s||"要確認")+'</option>').join("")+'</select>':"―";
    return '<input'+attr+' inputmode="numeric" maxlength="6" value="'+esc(v)+'" placeholder="要確認">';
   }
   let table='<table>';
   rows.forEach((row,i)=>{
    if(!i||(!summary&&i===1))table+='<tr><th>表示順</th>'+titles(i).map(x=>'<th>'+x+'</th>').join("")+'</tr>';
    table+='<tr><th>'+(i?"サバイバー "+i:"ハンター")+'</th>'+row.map((v,k)=>'<td>'+field(i,k,v)+'</td>').join("")+'</tr>';
   });
   body.innerHTML='<div class="analysisTools"><select id="pickReport" aria-label="分析する画像">'+reports.map((o,i)=>'<option value="'+i+'" '+(i===j?"selected":"")+'>'+pad(i+1)+'　'+(o.kind==="summary"?"試合結果":"詳細データ")+'</option>').join("")+'</select><button class="outline" id="exportStats">CSVを保存</button><button class="text" id="deleteStats">この記録を削除</button></div>'+
    '<div class="readSummary" id="reportMetrics"></div><div class="readTable">'+table+'</table></div>'+
    '<p>空欄は要確認です。「-」は画面の横線を表し、0と区別します。表示順はこの画像内の順番です。大会スコアへの自動登録はありません。</p>'+
    '<details><summary>元画像を確認する</summary></details>';
   body.querySelector("details").append(data.preview);
   function calculate(){
    const players=rows.slice(1);
    let text;
    if(summary){
     const n=players.filter(row=>row[0]==="脱出").length;
     const scale=frame?.m?.rules?.points;
     const score=scale||Score.points;
     text=players.every(row=>row[0])?n+"人脱出 ・ "+(4-n)+"人脱落　サバイバー "+score[n]+" 対 "+score[4-n]+" ハンター"+(scale?"（現在の配点）":"（標準配点）"):"脱出状況を確認してください";
     if(players.every(row=>/^\d+$/.test(row[1])))text+="　／　サバイバー最高 "+Math.max(...players.map(row=>+row[1]))+" 点";
    }else{
     const total=(k,suffix)=>{
      const values=players.map(row=>row[k]).filter(x=>/^\d+$/.test(x));
      return values.length?values.reduce((s,x)=>s+Number(x),0)+suffix+"（"+values.length+"人分）":"―";
     };
     text="解読合計 "+total(0,"%")+"　／　牽制合計 "+total(4,"秒");
    }
    $("#reportMetrics").textContent=text;
   }
   body.oninput=e=>{
    const {i,k}=e.target.dataset;if(i==null)return;
    const v=e.target.value;
    if(!summary||k!=="0")e.target.value=v==="-"?v:v.replace(/\D/g,"");
    rows[i][k]=e.target.value;calculate();
   };
   $("#pickReport").onchange=e=>show(+e.target.value);
   $("#deleteStats").onclick=()=>{reports.splice(j,1);show(Math.min(j,reports.length-1));};
   $("#exportStats").onclick=()=>{
    const csv=[["表示順","項目","数値・結果"]];
    rows.forEach((row,i)=>row.forEach((v,k)=>{
     if(summary&&!i&&!k)return;
     csv.push([i?"サバイバー "+i:"ハンター",titles(i)[k],v]);
    }));
    const url=URL.createObjectURL(new Blob(["\ufeff"+csv.map(row=>row.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="試合後分析-"+pad(j+1)+"-"+data.kind+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
   };
   calculate();
  }
  show(reports.length-1);
 }
 function mount(v,paint){
  video=v;draw=paint;
  $("#scanOpen").onclick=settings;
  $("#statsOpen").onclick=analysis;
 }
 return {mount,decorate,badge,analysis};
})();
