"use strict";
// Only the measured map and its current markers are sampled. Never persist a
// capture, transmit coordinates, or infer a marker from the order of picks.
const Spawn=(()=>{
 function paint(board,f,art,line,mix){
  const {canvas,x,y,w,h,cols,rows,cells,checks,names}=f.spawn;
  const sv=f.sv??1,hu=1-sv;
  const signature=[cols,rows,f.i,f.k].join("/");
  let root=board.querySelector(".spawn");
  const fresh=root?.dataset.grid!==signature;
  if(fresh){
   board.innerHTML=`<div class="spawn" data-grid="${signature}">
    <div class="spTitle"></div>
    <div class="spWing spLeft"></div>
    <div class="spWing spRight"></div>
    <div class="spMap${cols?"":" spLiveMap"}" style="--cols:${cols||1};--rows:${rows||1};width:${Math.min(972,Math.round(844*w/h))}px;height:${Math.min(844,Math.round(972*h/w))}px">
     <canvas width="${Math.round(w)}" height="${Math.round(h)}"></canvas>
     <div class="spSweep"></div>
     <div class="spTiles">${cells.map((_,i)=>`<div class="spTile"><small>${String.fromCharCode(65+i%cols)}${1+Math.floor(i/cols)}</small></div>`).join("")}</div>
    </div>
    <div class="spFoot"></div>
   </div>`;
   root=board.firstElementChild;
  }
  const set=(selector,markup)=>{
   const el=root.querySelector(selector);
   if(el.last!==markup){el.innerHTML=markup;el.last=markup;}
  };
  const team=(id,role)=>`<div class="spTeam club${id}"><small>${role}</small><b>${line(f.m?.teams[id]||"―",12)}</b></div>`;
  set(".spTitle",team(hu,"HUNTER")+`<div><small>${f.m?.fixed?stageName(f.m,f.i,0):"SET "+String(f.i+1).padStart(2,"0")+"　"+(f.k?"後半":"前半")}　 /　エリア選択</small><b>${line(f.map||"スポーン位置",14)}</b></div>`+team(sv,"SURVIVORS"));
  function card(p,j,ready){
   const hunter=j===4;
   return `<div class="spCard club${hunter?hu:sv}">
    <div class="spArt">${p?.char?art(p.char):""}</div>
    <div class="spInfo"><small class="${ready?"spReady":""}">${hunter?"H":String(j+1).padStart(2,"0")}　${ready?"◆ 選択済み":"◇ 選択中"}</small>
     <b style="font-size:${hunter?42:(p?.char?.length>7?23:29)}px">${line(p?.char||"未判定",11)}</b>
     ${p?.name?'<span>'+line(p.name,12)+'</span>':""}
     ${hunter?"":Analysis.badge(p,j,true)}
    </div></div>`;
  }
  set(".spLeft",card(f.players[4],4,cells.includes("hunter")));
  set(".spRight",f.players.slice(0,4).map((p,j)=>card(p,j,checks?.[names.indexOf(p.char)])).join(""));
  const map=root.querySelector(".spMap canvas");
  map.getContext("2d").drawImage(canvas,x,y,w,h,0,0,map.width,map.height);
  let delay=fresh?155:0;
  root.querySelectorAll(".spTile").forEach((tile,i)=>{
   const state=cells[i];
   if(tile.dataset.state!==state){
    const arriving=!tile.dataset.state;
    tile.dataset.state=state;
    tile.querySelector(".spSeal")?.remove();
    if(state){
     const mark=document.createElement("div");
     mark.className="spSeal club"+(state==="hunter"?hu:sv)+(arriving?" spEnter":"");
     mark.style.setProperty("--delay",delay+"ms");
     mark.innerHTML='<canvas width="148" height="148"></canvas><i></i><span class="spCompass"></span><span class="spSparks"></span>';
     tile.append(mark);
     if(state==="locked"||state==="hunter")mix?.place(state,i,delay);
     delay+=70;
    }
   }
   if(!state)return;
   // The same cell can change occupant. Refresh pixels without replaying
   // the entrance effect on timer ticks, operator edits or score updates.
   const size=h/rows*(cols===4?.46:.39);
   const cx=x+(i%cols+.5)*w/cols,cy=y+(Math.floor(i/cols)+(cols===4?.53:.525))*h/rows;
   tile.querySelector("canvas").getContext("2d").drawImage(canvas,cx-size/2,cy-size/2,size,size,0,0,148,148);
  });
  const n=checks?checks.filter(Boolean).length:cells.filter(v=>v==="locked").length;
  set(".spFoot",`<span class="club${hu}">HUNTER　<strong>${!cols?"―":cells.includes("hunter")?1:0}</strong> / 1</span><div><b>SPAWN SELECT</b>${CastClock.html}</div><span class="club${sv}">SURVIVORS　<strong>${n}</strong> / 4</span>`);
 }
 return {paint};
})();
