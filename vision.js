"use strict";
// All coordinates come from pixels in the selected window or local image.
const Vision=(()=>{
function gray(im,x,y) {
 const p=(Math.round(y)*im.width+Math.round(x))*4,d=im.data;
 return (d[p]+2*d[p+1]+d[p+2])/4;
}
function patch(im,x,y,w,h=w,n=14){
 const a=[];
 for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
  if(i>=n-4&&j>=n-4)continue;
  let v=0;
  for(const dy of [.23,.77])for(const dx of [.23,.77])v+=gray(im,x+(i+dx)*w/n,y+(j+dy)*h/n);
  a.push(Math.round(v/4)||0);
 }
 return a;
}
function norm(a){
 const m=a.reduce((s,v)=>s+v,0)/a.length,b=a.map(x=>x-m),l=Math.sqrt(b.reduce((s,v)=>s+v*v,0))||1;
 return b.map(x=>x/l);
}
function dot(a,b){
 let s=0;
 for(let i=0;i<a.length;i++)s+=a[i]*b[i];
 return s;
}
function active(im){
 const {width:w,height:h}=im;
 function lit(y){let n=0;for(let j=0;j<40;j++)if(gray(im,w*(.15+.017*j),y)>10)n++;return n>=29;}
 let t=0,b=h-1;
 while(t<h*.19&&!lit(t))t++;
 while(b>h*.81&&!lit(b))b--;
 if(t>=h*.19)t=0;
 if(b<=h*.81)b=h-1;
 return {w,t,h:b+1-t,r:(b+1-t)/935};
}
function peaks(a,b,sep,fn){
 const p=[];
 for(let i=Math.round(a);i<=b;i++){const v=fn(i);if(v>0)p.push({i,v});}
 const found=[];
 for(const x of p.sort((x,y)=>y.v-x.v)){
  if(!found.some(y=>Math.abs(x.i-y.i)<sep))found.push(x);
  if(found.length>=20)break;
 }
 return found;
}
function edges(im,x1,x2,y1,y2,vert,r,stride=2){
 const d=Math.max(2,Math.round(3*r));
 return peaks(vert?x1:y1,vert?x2:y2,7*r,i=>{
  let v=0,n=0;
  for(let j=vert?y1:x1;j<(vert?y2:x2);j+=stride){
   const c=vert?gray(im,i,j):gray(im,j,i);
   const dif=c-(vert?gray(im,i-d,j)+gray(im,i+d,j):gray(im,j,i-d)+gray(im,j,i+d))*.5;
   v+=Math.min(1,Math.max(0,(dif-6)/18));n++;
  }
  return v/n;
 });
}
// A dimmed BAN card may lose a vertical edge. Check the horizontal
// borders across its full width before accepting a one-sided candidate.
function banEdges(im,xs,y,s,r){
 const d=Math.max(2,Math.round(3*r));
 function support(x){
  let total=0;
  for(const j of [y,y+s]){
   for(let k=2;k<30;k++){
    const i=x+s*k/32;
    const diff=gray(im,i,j)-(gray(im,i,j-d)+gray(im,i,j+d))*.5;
    if(diff>7)total++;
   }
  }
  return total/56;
 }
 const boxes=[];
 for(const {i,v} of xs){
  if(v<.32)continue;
  for(const x of [i-s,i]){
   if(x<0||x+s>=im.width||boxes.some(b=>Math.abs(b.x-x)<s*1.07))continue;
   if(support(x)>.69)boxes.push({x,y,s});
  }
 }
 return boxes;
}
function row(im,x1,x2,y1,y2,min,max,r,count=0){
 const ys=edges(im,x1,x2,y1,y2,false,r).filter(x=>x.v>(count ? .38 : .06));
 for(const a of ys)for(const b of ys){
  const s=b.i-a.i;
  if(s<min*r||s>max*r)continue;
  const xs=edges(im,x1,x2,a.i+s*.07,b.i-s*.07,true,r);
  const out=count?[]:banEdges(im,xs,a.i,s,r);
  for(const l of xs.sort((a,b)=>a.i-b.i)){
   if(l.v<.21||out.some(o=>Math.abs(o.x-l.i)<s*1.06))continue;
   if(xs.some(u=>u.v>.28&&l.v+u.v>.72&&Math.abs(u.i-l.i-s)<s*.055)){
    out.push({x:l.i,y:a.i,s});
   }
  }
  if(out.length&&(!count||out.length===count))return out.sort((a,b)=>a.x-b.x);
 }
 return [];
}
// A darkened card often loses its border, while the character line is still
// readable. Find the first aligned row above the player IDs, never the IDs.
function labelRow(im,{w,t,h},dict){
 if(!dict||w<560)return;
 const centers=[.156,.249,.342,.435];
 let start=0;
 for(let y=Math.floor(t+h*.73);y<t+h*.922;y++){
  const lit=centers.filter(cx=>{
   let n=0;
   for(let x=(cx-.027)*w;x<(cx+.027)*w;x+=2)if(gray(im,x,y)>105)n++;
   return n>=Math.max(2,.0018*w);
  }).length;
  if(lit>=3){start||=y;continue;}
  const height=y-start,cy=(y+start)/2;start=0;
  if(height<.012*h||height>.036*h)continue;
  const s=w*(cy<t+.84*h ? .082 : .073);
  const slots=centers.map(cx=>({x:cx*w-s/2,y:cy-1.13*s,s,estimated:true}));
  if(slots.filter(({x,y})=>readLabel(im,x,y,s,dict,false).score>.59).length>=3)return slots;
 }
}
function boxes(im,frame,dict){
 const {w,t,r}=frame;
 // The enlarged talent layout can put the first card just 1% from
 // the left edge and scale portraits up to ~21% of the visible height.
 let sv=row(im,.03*w,.505*w,t+520*r,t+850*r,114,190,r,4);
 if(!sv.length)sv=row(im,.004*w,.505*w,t+500*r,t+875*r,150,212,r,4);
 if(!sv.length)sv=labelRow(im,frame,dict)||[];
 if(!sv.length)return;
 const {y,s}=sv[0];
 let hu=row(im,.55*w,.93*w,y-6*r,y+s+6*r,s/r-5,s/r+5,r,0);
 // The right frame fades during talent selection. The name stays centred on the column.
 if(hu.length!==1||Math.abs(hu[0].x+s/2-w*.73)>.06*w)hu=[{x:w*.73-s/2,y,s,estimated:true}];
 const bans=[.5,.015].map(l=>row(im,l*w,(l+.485)*w,t+295*r,t+500*r,70,132,r));
 return {picks:[...sv,...hu],bans};
}
// Trim a patch of bright text and resample glyphs independently of source resolution.
function ink(im,cx,cy,w,h,threshold){
 const x0=Math.max(0,Math.round(cx-w/2)),y0=Math.max(0,Math.round(cy-h/2));
 const endX=Math.min(im.width,Math.round(cx+w/2)),endY=Math.min(im.height,Math.round(cy+h/2));
 if(!threshold){
  let lo=255,hi=0;
  for(let y=y0;y<endY;y++)for(let x=x0;x<endX;x++){
   const v=gray(im,x,y);lo=Math.min(lo,v);hi=Math.max(hi,v);
  }
  if(hi-lo<28)return [];
  threshold=lo+(hi-lo)*.5;
 }
 const spans=[];
 let current;
 for(let x=x0;x<endX;x++){
  let a=endY,b=0;
  for(let y=y0;y<endY;y++)if(gray(im,x,y)>=threshold){a=Math.min(a,y);b=y+1;}
  if(b>a){
   if(!current){current={x,y:a,r:x,b,threshold};spans.push(current);}
   current.r=x+1;current.y=Math.min(a,current.y);current.b=Math.max(b,current.b);
  }else current=null;
 }
 return spans;
}
function mask(im,{x,y,r,b,threshold},w,h){
 const a=Array(w*h).fill(0);
 for(let j=y;j<b;j++)for(let i=x;i<r;i++){
  if(gray(im,i,j)<threshold)continue;
  const u=((i-x+.5)/(r-x))*w-.5,v=((j-y+.5)/(b-y))*h-.5;
  for(let k=Math.floor(v);k<=Math.ceil(v);k++)for(let l=Math.floor(u);l<=Math.ceil(u);l++){
   if(k>=0&&l>=0&&k<h&&l<w)a[k*w+l]+=(1-Math.abs(l-u))*(1-Math.abs(k-v));
  }
 }
 return norm(a);
}
function word(im,...args){
 const spans=ink(im,...args).filter(o=>o.b-o.y>1);
 if(!spans.length)return null;
 const box={...spans[0],r:spans.at(-1).r,y:Math.min(...spans.map(o=>o.y)),b:Math.max(...spans.map(o=>o.b))};
 const ratio=(box.r-box.x)/(box.b-box.y);
 if(ratio<.5||ratio>19)return null;
 return {ratio,v:mask(im,box,48,9)};
}
function fonts(catalog){
 // Read the rasterized dictionary in one batch to avoid hundreds of GPU readbacks.
 const c=document.createElement("canvas");c.width=1200;c.height=128*(Math.max(catalog.survivor.length,catalog.hunter.length,catalog.map.length)+1);
 const ctx=c.getContext("2d",{willReadFrequently:true});
 function build(list,map=false){
  const names=list.map(x=>x.name).concat("未選択");
  ctx.fillStyle="black";ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle="white";
  const cells=[];
  for(const name of names){
   const labels=map?["【"+name+"】 へ向かう","【"+name+"】へ向かう"]:[name,"「"+name+"」"];
   if(name==="書記官")labels.push("キーガン");
   for(const label of labels){
    for(const font of ['500 38px "Yu Gothic UI", sans-serif','bold 32px Meiryo, sans-serif']){
     const x=(cells.length%2)*600,y=Math.floor(cells.length/2)*64;
     ctx.font=font;ctx.fillText(label,x+12,y+47);cells.push({x,y,name});
    }
   }
  }
  const im=ctx.getImageData(0,0,c.width,cells.length*32);
  return cells.map(({x,y,name})=>({name,...word(im,x+300,y+32,600,64)}));
 }
 return [build(catalog.survivor),build(catalog.hunter),build(catalog.map,true)];
}
function readName(sig,dict){
 return matchName(sig,dict).name;
}
function matchName(sig,dict){
 if(!sig||!dict)return {name:"",score:0};
 let best=.42,name="";
 for(const t of dict){
  const d=Math.abs(Math.log(sig.ratio/t.ratio));
  if(d>.29)continue;
  const value=dot(sig.v,t.v)-.45*d;
  if(value>best){name=t.name;best=value;}
 }
 return {name:name==="未選択"?"":name,score:best};
}
// Long names may run into both neighbours. Try centred groups of complete
// strokes instead of cutting all five labels to the width of a portrait.
function readLabel(im,x,y,s,dict,ban,hunter=false){
 const best=labelAt(im,x,y,s,dict,ban,hunter,.13);
 if(!dict||ban||best.score>=.7)return best;
 // Search within the character line only. The following row is a player ID.
 for(const offset of [.09,.17]){
  const other=labelAt(im,x,y,s,dict,ban,hunter,offset);
  if(other.score>Math.max(.52,best.score))Object.assign(best,other);
 }
 return best;
}
function labelAt(im,x,y,s,dict,ban,hunter,offset){
 if(!dict)return {name:"",score:0};
 const cx=x+s*.5,cy=y+s*(1+offset);
 const spans=ink(im,cx,cy,s*(hunter?2.55:ban?1.65:1.86),s*.194).filter(o=>o.b-o.y>1);
 let best=.42,name="";
 for(let i=0;i<spans.length&&spans[i].x<cx;i++){
  const left=spans[i];
  for(let j=spans.length-1;j>=i&&spans[j].r>cx;j--){
   const right=spans[j],off=Math.abs((left.x+right.r)*.5-cx)/s;
   if(off>.095)continue;
   const group=spans.slice(i,j+1);
   const box={...left,r:right.r,y:Math.min(...group.map(o=>o.y)),b:Math.max(...group.map(o=>o.b))};
   // Reject a short substring inside a long name. The central 84% of a
   // portrait belongs to this label, even when its neighbours touch it.
   if(!ban&&!hunter&&spans.some(o=>(o.r<=box.x||o.x>=box.r)&&
    Math.abs((o.x+o.r)/2-cx)<.42*s&&o.b-o.y>.055*s))continue;
   const ratio=(box.r-box.x)/(box.b-box.y);
   if(ratio<.6||ratio>13)continue;
   const v=mask(im,box,48,9);
   for(const t of dict){
    const d=Math.abs(Math.log(ratio/t.ratio));
    if(d>.29)continue;
    const score=dot(v,t.v)-.4*d-.9*off;
    if(score>best){best=score;name=t.name;}
   }
  }
 }
 if(hunter&&offset===.13){
  // With no neighbours, use the whole line too, including corner brackets.
  for(const dy of [.125,.145,.09,.17]){
   const sig=word(im,cx,y+s*(1+dy),s*3.15,s*.19);
   if(!sig)continue;
   for(const t of dict){
    const d=Math.abs(Math.log(sig.ratio/t.ratio));
    if(d>.26)continue;
    const score=dot(sig.v,t.v)-.4*d;
    if(score>best){best=score;name=t.name;}
   }
  }
 }
 return {name,score:best};
}
// Portrait scores are correlations, not probabilities. A weak resemblance
// must not suppress a legible label, particularly in a dimmed BAN row.
function reconcile(face,text,pick){
 if(pick&&text.name&&text.score>=.61)return text.name;
 if(pick&&["脱出マスター","闘牛士"].some(v=>v===text.name||v===face.name)&&face.name!==text.name)return null;
 if(!face.name||face.name===text.name)return text.name;
 if(!text.name)return face.score>=.80?face.name:"";
 if(face.score<.83)return text.name;
 if(text.score<.54&&face.score>=.88)return face.name;
 return null; // Conflicting evidence: leave this slot for review.
}
// Coarse 8x8 brightness histograms of the four spectator glyphs. A blank
// slot must not vote for whichever template happens to be nearest.
const talentRefs=Object.entries({
 0:"0000000000124610013582500036527003774360035602100022400000012000",
 3:"0010100001445000056523100167420003574100001850000014251000000100",
 6:"0000011000033540006872100386860037699920020039810000085000000100",
 9:"0000000000342200004574301422761000478620263085400000200000000000"
}).map(([key,s])=>({key,v:norm(Array.from(s,Number))}));
function talentSignature(im,x,y,w,h){
 const bins=[];
 for(let j=0;j<8;j++)for(let i=0;i<8;i++){
  let sum=0;
  for(let dy=.5;dy<5;dy++)for(let dx=.5;dx<5;dx++){
   const c=gray(im,x+(i+dx/5)*w/8,y+(j+dy/5)*h/8);
   sum+=Math.max(0,Math.min(1,(c-79)/85));
  }
  bins.push(Math.round(sum*9/25));
 }
 return bins;
}
function readTalents(im,box){
 const {x,y,w,h}=box;
 if(x<0||x+w>im.width||y<0||y+h>im.height)return [];
 const matches=[];
 // A single icon may occupy either slot or be centred between them.
 for(const offset of [0,1,.5]){
  const scores=talentRefs.map(()=>0);
  for(const shift of [-.06,0,.06]){
   const bins=talentSignature(im,x,y+(offset+shift)*h/2,w,h/2);
   const ink=bins.reduce((n,k)=>n+k,0);
   if(ink<27||ink>260)continue;
   const v=norm(bins);
   talentRefs.forEach((ref,i)=>scores[i]=Math.max(scores[i],dot(v,ref.v)));
  }
  const best=Math.max(...scores),i=scores.indexOf(best);
  if(best<.75||scores.some((s,j)=>j!==i&&s>best-.1))continue;
  matches.push({key:talentRefs[i].key,offset,score:best});
 }
 const pair=matches.filter(m=>m.offset!==.5);
 if(pair.length===2&&pair[0].key!==pair[1].key)return pair;
 return matches.sort((a,b)=>b.score-a.score).slice(0,1);
}
function area(im,{w,t,r}){
 // Detect the four cream portrait frames independently. On bright maps
 // a white grid can disappear into the terrain. Capture may stretch X and Y.
 const lines=edges(im,.69*w,.99*w,t+145*r,t+700*r,true,r).filter(o=>o.v>.4).sort((a,b)=>a.i-b.i);
 for(const {i:x} of lines){
  for(const right of lines){
   const scale=(right.i-x)/94;
   if(scale<.68*r||scale>1.42*r)continue;
   const tops=edges(im,x+8*scale,x+83*scale,t+22*r,t+810*r,false,r).filter(o=>o.v>.65).sort((a,b)=>a.i-b.i);
   for(const first of tops)for(const last of tops){
    const z=(last.i-first.i)/435;
    if(z<.78*r||z>1.38*r||z/scale<.80||z/scale>1.27)continue;
    if(![1,2].every(j=>tops.some(u=>Math.abs(u.i-first.i-145*j*z)<5*z)))continue;
    const cards=Array.from({length:4},(_,i)=>({x:x+4*scale,y:first.i+(5+145*i)*z,s:86*scale,z}));
    // The broad pale strip under each portrait distinguishes top edges
    // from bottom edges and excludes ordinary lists and the result table.
    const framed=cards.filter(card=>{
     let bright=0;
     for(let j=1;j<10;j++)if(gray(im,card.x+card.s*j/10,card.y+97*z)>114)bright++;
     return bright>=6;
    });
    if(framed.length>=3)return cards;
   }
  }
 }
}
// Even if names or the right-hand roster are obscured, the spawn grid is
// enough to identify this scene. Require both axes to avoid draft frames.
function spawnGrid(im,{w,t,h,r},rail=false){
 // Require the outside lines as well. A partial crop must never be stretched
 // into a different map or pick up the adjacent roster.
 function axis(lines,min,max,centre,tolerance){
  const strong=lines.filter(l=>l.v>(rail ? .27 : .47)).map(l=>l.i).sort((a,b)=>a-b);
  for(const start of strong)for(const end of strong.slice().reverse()){
   if(Math.abs((start+end)/2-centre)>tolerance)continue;
   for(const count of [4,3]){
    const step=(end-start)/count;
    if(step<min||step>max)continue;
    if(Array.from({length:count-1},(_,i)=>start+(i+1)*step).every(x=>strong.some(v=>Math.abs(v-x)<step*.043)))
     return {start,step,count};
   }
  }
 }
 // A full-height grid line does not require sampling every other pixel.
 const stride=Math.max(2,Math.round(7*r));
 const x=axis(edges(im,.17*w,.83*w,t+.16*h,t+.8*h,true,r,stride),.085*w,.17*w,.5*w,.06*w);
 if(!x)return;
 const y=axis(edges(im,x.start+5,x.start+x.step*x.count-5,t+.015*h,t+.985*h,false,r,stride),.18*h,.32*h,t+.48*h,.10*h);
 if(!y)return;
 const cells=[];
 for(let j=0;j<y.count;j++)for(let i=0;i<x.count;i++){
  const left=x.start+i*x.step,top=y.start+j*y.step;
  const pixel=(u,v)=>4*(Math.round(top+v*y.step)*w+Math.round(left+u*x.step));
  const d=im.data;
  // A preview already has a name underneath it. The hunter alone has
  // a red perimeter. Shared edges are insufficient to claim a neighbour.
  let ink=0,white=0,red=0;
  for(let a=0;a<60;a++){
   const u=.1+a/75;
   for(let b=0;b<12;b++){
    const p=pixel(u,.72+b*.013);
    if(d[p]>145&&d[p+1]>161&&d[p+2]>162)ink++;
   }
  }
  for(let side=0;side<4;side++){
   let light=0,warm=0;
   for(let a=0;a<24;a++){
    const u=.14+a*.03;
    let hi=false,hot=false;
    for(let b=-4;b<=4;b++){
     const v=(side%2)+b*r/(side<2?y.step:x.step);
     const p=side<2?pixel(u,v):pixel(v,u);
     hi||=d[p]>174&&d[p+1]>180&&d[p+2]>185;
     hot||=d[p]>170&&d[p]>d[p+1]*1.35&&d[p]>d[p+2]*1.35;
    }
    light+=hi;warm+=hot;
   }
   white+=light>=16;red+=warm>=16;
  }
  cells.push(red>=3?"hunter":ink>=7?(white>=3?"locked":"preview"):"");
 }
 return {x:x.start,y:y.start,w:x.step*x.count,h:y.step*y.count,cols:x.count,rows:y.count,cells};
}
const cols=[687,917,1104,1334,1553];
const scoreCells=[[1301,100],[475,659],[795,659],[1120,659],[1450,659]];
const unpack=s=>norm(Array.from(atob(s),v=>v.charCodeAt(0)));
const refs=o=>Object.entries(o).flatMap(([name,arr])=>arr.map(s=>({name,v:unpack(s)})));
const samples=refs(VisionData.faces),digits=refs(VisionData.digits),states=VisionData.status.map(unpack);
function nearest(v,lib,min){
 let best=min,name="";
 for(const t of lib){
  const value=dot(v,t.v);
  if(value>best){best=value;name=t.name;}
 }
 return name;
}
// Debounce each slot on its own. Compression noise in one card must never
// prevent another card from updating or erase a previously identified name.
function tracker(){
 let last,stable;
 function accept(next){
  if(!next){last=stable=null;return;}
  const prev=last;last=next;
  if(prev?.kind!==next.kind)return;
  if(stable?.kind!==next.kind)stable=null;
  const vote=(v,p,old)=>v&&v===p?v:old||"";
  if(next.kind==="area"){
   const icons=next.icons.map((o,i)=>({...o,name:vote(o.name,prev.icons[i]?.name,stable?.icons[i]?.name)}));
   return stable={...next,icons,hunter:vote(next.hunter,prev.hunter,stable?.hunter),ready:next.ready&&prev.ready};
  }
  if(next.map&&next.map===prev.map&&stable?.map&&stable.map!==next.map)stable=null;
  const picks=next.picks.map((v,i)=>{
   if(next.conflicts?.["p"+i]||next.empty[i]&&prev.empty[i])return "";
   return vote(v,prev.picks[i],stable?.picks[i]);
  });
  const bans=next.bans.map((row,j)=>{
   const old=stable?.bans[j]||[];
   if(row.length!==prev.bans[j].length||row.length<old.length)return old;
   return row.map((v,i)=>next.conflicts?.["b"+j+"-"+i]?"":vote(v,prev.bans[j][i],old.length===row.length?old[i]:""));
  });
  const map=vote(next.map,prev.map,stable?.map);
  const phase=vote(next.phase,prev.phase,stable?.phase)||"BAN・PICK";
  const locks=next.locks?.map((v,i)=>v&&prev.locks?.[i]&&next.picks[i]===prev.picks[i]);
  const named=next.named?.map((v,i)=>v&&prev.named?.[i]&&next.picks[i]===prev.picks[i]);
  return stable={...next,picks,bans,map,phase,locks,named};
 }
 accept.pause=()=>{last=null;};
 return accept;
}
// For a screenshot of the broadcast window, locate the game between
// the two rails. Do not treat the site's own portraits as the input.
function insetFrame(im){
 const w=im.width,h=im.height,r=h/935;
 const sides=edges(im,.05*w,.95*w,.17*h,.62*h,true,r).filter(o=>o.v>.74);
 // A tall BAN column can add extra vertical lines. Select the pair
 // consistent with the height of the video and the lower strip.
 const lines=edges(im,w*.27,w*.73,3,h-4,false,r).filter(o=>o.v>.65);
 let best=Infinity,x,width,end;
 for(const left of sides)for(const right of sides){
  const span=right.i-left.i;
  if(span<w*.42||span>w*.84||Math.abs(left.i+span*.5-w*.5)>.05*w)continue;
  for(const a of lines)for(const b of lines){
   if(b.i<h*.59)continue;
   const error=Math.abs(b.i-a.i-span*824/1536);
   if(error<best&&error<span*.005){best=error;x=left.i;width=span;end=b;}
  }
 }
 if(!end)return;
 const y=Math.max(0,Math.round(end.i-width*824/1536)+3);
 const height=end.i-y-3;
 const data=new Uint8ClampedArray(width*height*4);
 for(let j=0;j<height;j++){
  const p=((y+j)*w+x)*4;
  data.set(im.data.subarray(p,p+width*4),j*width*4);
 }
 return {data,width,height,x,y};
}
// Lobby headings appear in two separate columns on each side of the screen.
// Locate paired text bands, allowing for letterboxing and the cropped top in cast mode.
function lobby(im,{w,t,h}){
 if(w<480||h<270)return false;
 const d=im.data;
 function band(left,right,y){
  let n=0;
  for(let x=Math.round(left*w);x<right*w;x+=2){
   const p=4*(y*w+x);
   if(d[p]>141&&d[p+1]>155&&d[p+2]>156)n++;
  }
  return n*2/((right-left)*w);
 }
 function paired(a,b,c,e,start,end){
  let run=0;
  for(let y=Math.round(t+start*h);y<t+end*h;y++){
   const u=band(a,b,y),v=band(c,e,y);
   if(u>.065&&v>.065&&u<.7&&v<.7)run++;
   else{
    if(run>=h*.012&&run<h*.05)return y-run/2;
    run=0;
   }
  }
 }
 const roles=paired(.063,.18,.30,.397,.14,.34);
 if(!roles)return false;
 const mode=paired(.552,.65,.77,.866,.56,.76);
 if(!mode||Math.abs((mode-roles)/h-.45)>.05)return false;
 return !!paired(.55,.65,.77,.86,(mode-t)/h+.035,(mode-t)/h+.115);
}
// Read the countdown independently of the character row. The clock changes
// from cyan to red; the area header uses white numerals immediately before 秒.
let clockFonts;
function buildClockFonts(){
 const c=document.createElement("canvas");c.width=740;c.height=64;
 const ctx=c.getContext("2d",{willReadFrequently:true});
 const nums=digits.slice(),wait=[];
 for(const font of ['bold 38px Arial','500 38px "Yu Gothic UI"','bold 34px Meiryo','bold 13px Meiryo','bold 16px Meiryo']){
  ctx.fillStyle="black";ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle="white";ctx.font=font;
  for(let i=0;i<10;i++){
   ctx.clearRect(0,0,64,64);ctx.fillText(i,5,46);
   const im=ctx.getImageData(0,0,64,64),o=ink(im,32,32,64,64,128)[0];
   if(o)nums.push({name:String(i),v:mask(im,o,10,14)});
  }
  if(parseInt(font.split(" ")[1],10)<20)continue;
  ctx.clearRect(0,0,c.width,64);ctx.fillText("次のラウンドを待っています",8,46);
  wait.push(word(ctx.getImageData(0,0,c.width,64),370,32,740,64,128));
 }
 return {nums,wait:wait.filter(Boolean)};
}
function clockAt(im,cx,cy,z,area,pass=0){
 const x0=Math.max(0,Math.round(cx-(area?190:55)*z)),x1=Math.min(im.width,Math.round(cx+(area?186:56)*z));
 const y0=Math.max(0,Math.round(cy-21*z)),y1=Math.min(im.height,Math.round(cy+21*z));
 const width=x1-x0,height=y1-y0;
 if(width<10||height<9)return;
 const d=im.data,bin={width,height,data:new Uint8Array(width*height*4)};
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const p=(y*im.width+x)*4,r=d[p],g=d[p+1],b=d[p+2];
  const red=r>132&&r>g*1.58&&r>b*1.45;
  const cyan=pass===1?g>112&&b>118&&r<g*.85:pass===2?g>157&&b>155&&r<g*.68:g>129&&b>130&&r<g*.74;
  if(red||(area?Math.min(r,g,b)>158:pass===3?Math.min(r,g,b)>158:cyan)){
   const i=((y-y0)*width+x-x0)*4;
   bin.data[i]=bin.data[i+1]=bin.data[i+2]=255;
  }
 }
 const spans=ink(bin,width/2,height/2,width,height,128).filter(o=>o.b-o.y>8*z).flatMap(o=>{
  // Downscaled feeds can merge adjacent numerals by one antialiased pixel.
  const w=o.r-o.x;
  if(w<23*z||w>38*z||o.b-o.y<14*z)return [o];
  let split=0,min=Infinity;
  for(let x=Math.round(o.x+.4*w);x<=o.x+.6*w;x++){
   let cost=Math.abs(x-o.x-w/2);
   for(let y=o.y;y<o.b;y++)if(gray(bin,x,y)&&gray(bin,x-1,y))cost++;
   if(cost<min){min=cost;split=x;}
  }
  if(min>6*z)return [o];
  return [{...o,r:split},{...o,x:split}];
 });
 const chars=spans.map(o=>{
  const h=o.b-o.y,w=o.r-o.x;
  if(h<13*z||h>29*z||w>18.8*z||w<3*z)return "";
  return nearest(mask(bin,o,10,14),clockFonts.nums,.66);
 });
 for(let i=0;i<chars.length;i++){
  if(!chars[i])continue;
  let value=chars[i];
  // Don't turn a partially recognized two-digit time into a single digit.
  const nearby=j=>spans[j]&&spans[j].r-spans[j].x>=5*z&&spans[j].b-spans[j].y>=14*z;
  if(nearby(i-1)&&spans[i].x-spans[i-1].r<7*z)continue;
  if(chars[i+1]&&spans[i+1].x-spans[i].r<8*z)value+=chars[++i];
  else if(!area&&nearby(i+1)&&spans[i+1].x-spans[i].r<7*z)continue;
  const end=spans[i].r+x0;
  if(area||pass===3){
   // Discard other narrow strokes in the sentence and player overlays.
   const after=spans.slice(i+1);
   if(!after.length||after[0].x-spans[i].r>9*z||after.at(-1).r-spans[i].r>38*z)continue;
  }
  if(!area&&Math.abs(end-cx)>32*z)continue;
  if(+value<=60)return +value;
 }
}
function draftClock(im,fr,b){
 clockFonts??=buildClockFonts();
 const {x,y,s}=b.picks[0],small=(y-fr.t)/s>4.38;
 const z=s/(small?139:158),cy=y-(small?386:337)*z;
 const left=x+(small?320:340)*z,right=b.picks[4].x+(small?42:54)*z;
 const readings=[];
 let waiting=false;
 for(const [side,anchor] of [["survivor",left],["hunter",right]]){
  const sig=word(im,anchor,cy,398*z,34*z);
  // Rounding a 70px portrait edge can shift the projected baseline by
  // several pixels on downscaled feeds. Match the complete waiting line.
  const matchesWait=s=>s&&clockFonts.wait.some(t=>Math.abs(s.ratio-t.ratio)<3&&dot(s.v,t.v)>.51);
  if(matchesWait(sig)||((!sig||sig.ratio>10)&&[-7,7].some(dy=>matchesWait(word(im,anchor,cy+dy*z,398*z,34*z))))){
   waiting=true;continue;
  }
  // Both sides have a "waiting" sentence. Only a compact timer line has
  // bright ink directly before and after the coloured digits.
  let mid=anchor;
  if(sig?.ratio<8){
   const spans=ink(im,anchor,cy,267*z,34*z,124).filter(o=>o.b-o.y>10*z);
   if(spans.length>=3){
    const width=(spans.at(-1).r-spans[0].x)/z,center=(spans.at(-1).r+spans[0].x)/2;
    if(width>=88&&width<=168&&Math.abs(center-mid)<48*z)mid=center;
   }
  }
  const lit=(offset,w)=>ink(im,mid+offset*z,cy,w*z,34*z,124).some(o=>o.b-o.y>11*z);
  const framed=lit(-35,51)&&lit(61,31);
  const votes=new Map();
  for(let pass=0;pass<3;pass++){
   const n=clockAt(im,mid+34*z,cy,z,false,pass);
   if(n!=null)votes.set(n,(votes.get(n)||0)+1);
  }
  if(!votes.size&&framed&&sig?.ratio<8){
   const n=clockAt(im,mid+34*z,cy,z,false,3);
   if(n!=null)votes.set(n,1);
  }
  const [[seconds,count]=[],runner]=[...votes].sort((a,b)=>b[1]-a[1]);
  if(count&&count!==runner?.[1]&&(framed||count>=2))readings.push({side,seconds,weight:count+(framed?4:0)});
 }
 readings.sort((a,b)=>b.weight-a.weight);
 if(readings.length&&readings[0].weight!==readings[1]?.weight){
  const {side,seconds,weight}=readings[0];
  if(!waiting||weight>4)return {side,seconds};
 }
 if(waiting)return {waiting:true};
}
function reader(catalog){
 let dict;
 function scan(im,previous=[],allowInset=true,preferMap=false){
  if(!dict&&catalog)dict=fonts(catalog);
  const fr=active(im),{w,t,r}=fr;
  const measured=preferMap?spawnGrid(im,fr):null;
  const roster=preferMap?area(im,fr):null;
  const b=measured||roster?null:boxes(im,fr,dict?.[0]);
  if(!b){
   const cards=preferMap?roster:area(im,fr);
   if(!cards){
    if(measured)return {kind:"area",icons:[],hunter:"",ready:false,grid:measured};
    if(lobby(im,fr))return {kind:"lobby"};
    const grid=measured||spawnGrid(im,fr);
    if(grid)return {kind:"area",icons:[],hunter:"",ready:false,grid};
    const inner=allowInset&&insetFrame(im);
    if(!inner)return;
    const found=scan(inner,previous,false);
    if(found?.icons)for(const o of found.icons){o.x+=inner.x;o.y+=inner.y;}
    if(found?.grid){found.grid.x+=inner.x;found.grid.y+=inner.y;}
    if(found?.viewport){found.viewport.x+=inner.x;found.viewport.y+=inner.y;}
    return found;
   }
   const lib=[...previous,...samples],sx=cards[0].s/86,z=cards[0].z;
   const icons=cards.map(({x,y,s})=>{
    const v=norm(patch(im,x,y,s,86*z));
    const text=word(im,x+194*sx,y+45*z,196*sx,32*z);
    const label=matchName(text,dict?.[0]),byFace=nearest(v,lib,.78);
    const name=label.score>=.61?label.name:label.name&&byFace&&label.name!==byFace?"":label.name||byFace;
    const box={name,x:x-62*sx,y:y-3*z,w:54*sx,h:108*z};
    return {...box,talents:readTalents(im,box)};
   });
   // Area selection puts the hunter on the left. The second line is the character,
   // not the account name. Its baseline is relative to the survivor card stack.
   const y=cards[0].y+354*z;
   const hunter=readName(word(im,w*.105,y,254*z,30*z),dict?.[1])||
    readName(word(im,w-cards[0].x-120*z,y+4*z,310*z,34*z),dict?.[1]);
   const checks=cards.map(box=>{
    let green=0;
    for(let j=80;j<119;j+=2)for(let i=211;i<258;i+=2){
     if(box.x+i*sx>=w)continue;
     const p=(Math.round(box.y+j*z)*w+Math.round(box.x+i*sx))*4;
     if(im.data[p+1]>100&&im.data[p+1]>im.data[p]*1.18&&im.data[p+1]>im.data[p+2]*1.15)green++;
    }
    return green>6;
   });
   clockFonts??=buildClockFonts();
   const seconds=clockAt(im,w*.293,cards[0].y-106*z,z,true);
   const grid=measured||spawnGrid(im,fr)||spawnGrid(im,fr,true);
   // A confirmed roster is enough to show the live centre. Do not infer
   // cell positions or place seals until both grid axes are measurable.
   const viewport={x:.21*w,y:t+.045*fr.h,w:.56*w,h:.91*fr.h,cols:0,rows:0,cells:[]};
   return {kind:"area",icons,hunter,ready:checks.every(Boolean),checks,grid,viewport,clock:{seconds}};
  }
  const refs=[],empty=[],conflicts={},named=[];
  function read({x,y,s},role,ban,index){
   const v=norm(patch(im,x,y,s));
   const face={name:"",score:.72};
   for(const sample of samples){
    const score=dot(v,sample.v);
    if(score>face.score&&(!catalog||catalog[role?"hunter":"survivor"].some(c=>c.name===sample.name))){
     face.score=score;face.name=sample.name;
    }
   }
   const text=readLabel(im,x,y,s,dict?.[role],ban,role===1&&!ban);
   const decision=reconcile(face,text,!ban);
   if(decision===null)conflicts[ban?"b"+role+"-"+index:"p"+index]={face:face.name,text:text.name};
   const label=decision||"";
   if(!ban)empty.push(label==="未選択");
   const name=label==="未選択"?"":label;
   if(!ban)named[index]=!!name&&name===text.name&&text.score>=.61;
   if(!ban&&name&&role===0)refs.push({v,name});
   return name;
  }
  const picks=b.picks.map((box,j)=>read(box,Number(j===4),false,j));
  const bans=b.bans.map((xs,j)=>xs.map((box,k)=>read(box,j,true,k)));
  const map=readName(word(im,w*.5,t+122*r,w*.42,36*r),dict?.[2]);
  const locks=[];
  const phase=stageName(im,b,picks,bans,locks);
  const assigning=(b.picks[0].y-fr.t)/b.picks[0].s<=4.38;
  return {kind:"draft",picks,bans,phase,map,refs,empty,conflicts,locks,named,assigning,clock:draftClock(im,fr,b)};
 }
 return scan;
}
function stageName(im,b,picks,bans,locks){
 const checks=b.picks.map(({x,y,s})=>{
  let yellow=0,cyan=0;
  for(let j=.77;j<.97;j+=.012)for(let i=.75;i<.98;i+=.012){
   const p=(Math.round(y+j*s)*im.width+Math.round(x+i*s))*4;
   const [a,g,c]=[im.data[p],im.data[p+1],im.data[p+2]];
   if(g>100&&a>c*1.32&&g>c*1.25)yellow++;
   if(g>160&&a<g*.77&&c>150)cyan++;
  }
  return yellow>18?"lock":cyan>6?"talent":"";
 });
 locks.push(...checks.map(x=>x==="lock"||x==="talent"));
 if(checks.every(x=>x==="lock"))return "天賦確定";
 if(checks[4]==="talent")return "ハンター天賦";
 if(checks.slice(0,4).every(x=>x==="talent"))return "サバイバー天賦";
 if(picks[4])return "ハンター PICK";
 const n=picks.slice(0,4).filter(Boolean).length;
 if(n===4)return checks.slice(0,4).every(x=>x==="lock")?"サバイバー確定":"サバイバー PICK";
 // Identify the highlighted side. Counts alone cannot distinguish a completed move from the next turn.
 const {w,t,r}=active(im);
 const brightness=f=>{
  let v=0;
  for(let j=184;j<260;j+=4)for(let i=-180;i<180;i+=5)v+=gray(im,w*f+i*r,t+j*r);
  return v;
 };
 const right=brightness(.72)>brightness(.28);
 if(right&&bans[0].length)return "サバイバー BAN";
 if(!right&&bans[1].length&&!n&&bans[1].some(Boolean))return "ハンター BAN";
 return "サバイバー PICK";
}
function numberAt(im,x,y,w,h,percent=false){
 const spans=ink(im,x,y,w,h,135).filter(o=>o.r-o.x>=w*.021);
 if(spans.length===1&&spans[0].b-spans[0].y<h*.2&&spans[0].r-spans[0].x>h*.16)return "-";
 if(!spans.length)return "";
 if(percent&&spans.length>1&&spans.at(-1).r-spans.at(-1).x>h*.62)spans.pop();
 let value="";
 for(const o of spans){
  if(o.b-o.y<h*.42||o.r-o.x>h*.63)return "";
  const n=nearest(mask(im,o,10,14),digits,.67);
  if(!n)return "";
  value+=n;
 }
 return value;
}
function detailGrid(im){
 const w=im.width,h=im.height;
 const lines=edges(im,w*.08,w*.92,h*.11,h*.94,false,h/1016).filter(o=>o.v>.64).map(o=>o.i).sort((a,b)=>a-b);
 for(let i=0;i<=lines.length-5;i++){
  const ys=lines.slice(i,i+5),r=(ys[4]-ys[1])/380;
  if(r<h/1500||r>h/750||Math.abs(ys[1]-ys[0]-179*r)>10*r||[2,3].some(j=>Math.abs(ys[j]-ys[j-1]-127*r)>8*r))continue;
  const rows=ys.map((y,j)=>cols.map((x,k)=>numberAt(im,x*w/1912,y-23*r,145*r,46*r,j>0&&k===0)));
  return {kind:"details",rows};
 }
}
function summary(im){
 const {w,t,h}=active(im);
 // The status and point labels are anchored around the game centre.
 const scales=[w/1918,h/935,h/962];
 for(const r of scales){
  const cx=w*.5;
  const outcome=[526,841,1114,1415].map(x=>{
   const a=word(im,cx+(x-959)*r,t+308*r,150*r,42*r,155);
   if(!a)return "";
   const j=states.findIndex(v=>dot(a.v,v)>.61);
   return ["脱出","行方不明"][j]||"";
  });
  if(outcome.filter(Boolean).length<2)continue;
  const rows=scoreCells.map(([x,y],j)=>[j?outcome[j-1]:"",numberAt(im,cx+(x-959)*r,t+(y-22)*r,150*r,42*r)]);
  return {kind:"summary",rows};
 }
}
function result(im){return detailGrid(im)||summary(im);}
// The blue spotlight and hint appear before the dark emblem is painted.
// Check both stages so we can show the lineup from the start of loading.
function loading(im,w,t,h){
 function mean(left,right,top,bottom){
  let sum=0,n=0;
  for(let y=t+h*top;y<t+h*bottom;y+=4)for(let x=w*left;x<w*right;x+=4){
   sum+=gray(im,x,y);n++;
  }
  return sum/n;
 }
 const upper=mean(.4,.6,.1,.21);
 const light=Math.max(upper,mean(.42,.58,.22,.34));
 if(light<46||light>145||upper<light*.55)return false;
 const center=mean(.38,.62,.34,.55);
 if(center>light*.94)return false;
 // Before the emblem, the centre is still bright. Require a strong
 // falloff to both edges to distinguish the spotlight from a draft.
 const edgeLimit=center>upper*.78 ? .4 : .56;
 if([.1,.78].some(x=>mean(x,x+.12,.3,.65)>light*edgeLimit))return false;
 if(mean(.22,.78,.69,.84)>light*.57||mean(.45,.55,.86,.94)>light*.72)return false;
 // The hint is above the bottom edge. Reject player names, a black
 // interruption, and corner overlays by requiring ink on both sides.
 let rows=0;
 for(let y=Math.round(t+.86*h);y<t+.943*h;y++){
  let left=0,right=0;
  for(let x=Math.round(.36*w);x<.64*w;x+=2){
   if(gray(im,x,y)>73){if(x<w/2)left++;else right++;}
  }
  if(Math.min(left,right)>.003*w&&Math.max(left,right)<.058*w)rows++;
 }
 return rows>=h*.006&&rows<=h*.045;
}
function scene(im){
 const {w,t,h}=active(im);
 // Small white lettering and green indicators in the two objective rows.
 let green=0,white=0;
 for(let y=t+.012*h;y<t+.108*h;y+=2)for(let x=.36*w;x<.65*w;x+=2){
  const p=(Math.floor(y)*w+Math.floor(x))*4,g=im.data[p+1];
  if(g>95&&g>im.data[p]*1.23&&g>im.data[p+2]*1.3)green++;
  if(Math.min(g,im.data[p],im.data[p+2])>175)white++;
 }
 if(green>8&&white>50)return "game";
 // Thin bright radial fractures in the loading screen, outside the central emblem.
 const rays=[[190,421,470,423],[187,317,470,383],[1480,608,1770,684],[470,803,692,639],[692,639,835,545]];
 for(const r of [w/1915,h/935,h/964]){
 const hits=rays.filter(([x,y,u,v])=>{
  let lit=0;
  for(let i=0;i<32;i++){
   const a=w/2+(x+(u-x)*i/32-957.5)*r,b=t+(y+(v-y)*i/32)*r;
   const dx=0,dy=14*r;
   const bg=(gray(im,a+dx,b+dy)+gray(im,a-dx,b-dy))/2;
   for(let j=-8;j<=8;j++){
    if(gray(im,a+dx*j/10,b+dy*j/10)>bg+29){lit++;break;}
   }
  }
  return lit>=19;
 });
 if(hits.length>=4)return "glass";
 }
 return loading(im,w,t,h)?"loading":"";
}
return {reader,result,summary,tracker,scene,grid:im=>spawnGrid(im,active(im))};
})();
