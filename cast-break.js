"use strict";
// The outgoing lineup is the pane. Keep the live feed running behind it,
// opening holes in the DOM along the same edges that launch the glass.
const CastBreak=(()=>{
 const W=1920,H=1080,X=972,Y=514,TAU=2*Math.PI;
 const clamp=x=>Math.max(0,Math.min(1,x));
 function fracture(){
  let seed=283;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647;}
  const count=23,pieces=[],lines=[];
  const rays=Array.from({length:count},(_,i)=>{
   const angle=(i+.48*rand())*TAU/count;
   return [0,42,88,155,242,356,516,705,954,1390].map((r,k)=>{
    const a=angle+(rand()-.5)*.098,d=r*(1+(rand()-.5)*(k===9?.12:.27));
    return [Math.round(X+d*Math.cos(a)),Math.round(Y+d*Math.sin(a))];
   });
  });
  function line(points,start,span,weight){
   lines.push({points,start,span,weight});
  }
  const joins=rays.map(()=>[0,1+Math.floor(rand()*2),3+Math.floor(rand()*2),5+Math.floor(rand()*2),7+Math.floor(rand()*2),9]);
  rays.forEach((ray,i)=>{
   const j=(i+1)%count,other=rays[j],start=rand()*128;
   line(ray,start,138+rand()*65,1+rand()*2);
   // Hairline branches fan out ahead of the main separation.
   for(let b=1;b<7;b++){
    const [x,y]=ray[b],f=.16+rand()*.5;
    line([[x,y],[x+(other[b][0]-x)*f,y+(other[b][1]-y)*f],
     [x+(other[b+1][0]-x)*f,y+(other[b+1][1]-y)*f]],start+35+b*21,95,.7+rand());
   }
   for(let k=0;k<5;k++){
    const a=joins[i][k],b=joins[i][k+1],c=joins[j][k],d=joins[j][k+1];
    const pts=[...ray.slice(a,b+1),...other.slice(c,d+1).reverse()];
    if(k<4)line([ray[b],other[d]],start+62+k*48,64,1+rand());
    const angle=(i+.5)*TAU/count;
    const cx=pts.reduce((sum,p)=>sum+p[0],0)/pts.length,cy=pts.reduce((sum,p)=>sum+p[1],0)/pts.length;
    pieces.push({path:"M"+pts.join("L")+"Z",cx,cy,angle,
     pts:pts.map(([x,y])=>[x-cx,y-cy]),start:332+59*k+rand()*92,
     speed:850+rand()*900,spin:rand()*5-2.5,tilt:rand()*7+2,depth:.35+rand()*1.6});
   }
  });
  const chips=Array.from({length:105},()=>({a:rand()*TAU,t:328+rand()*360,r:rand()*410,
   size:3+rand()**3*34,spin:rand()*18-9,v:475+rand()*1150}));
  return {pieces,lines,chips};
 }
 function play(board,layer,pane,preview=false){
  const canvas=document.createElement("canvas");
  canvas.className="fxShatter";canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext("2d");
  if(!ctx)return;
  const {pieces,lines,chips}=fracture();
  const wait=preview?530:0;
  pane.classList.add("fxPane");pane.setAttribute("aria-hidden","true");
  board.append(pane);layer.append(canvas);
  const clock=canvas.animate([{opacity:1},{opacity:1,offset:.8},{opacity:0}],{duration:1810+wait,fill:"both"});
  let raf,disposed=false,remaining=pieces.length;
  function stop(){
   disposed=true;cancelAnimationFrame(raf);clock.cancel();canvas.remove();pane.remove();
  }
  clock.onfinish=stop;
  function cracks(ms){
   const alpha=clamp((495-ms)/155);
   ctx.lineJoin="round";
   for(const l of lines){
    const progress=clamp((ms-l.start)/l.span)*(l.points.length-1);
    if(!progress)continue;
    ctx.beginPath();ctx.moveTo(...l.points[0]);
    for(let j=0;j<progress;j++){
     const [x,y]=l.points[j],[u,v]=l.points[j+1],p=Math.min(1,progress-j);
     ctx.lineTo(x+(u-x)*p,y+(v-y)*p);
    }
    ctx.globalAlpha=alpha*.82;ctx.strokeStyle="#071421";ctx.lineWidth=l.weight*2.5;ctx.stroke();
    ctx.globalAlpha=alpha;ctx.strokeStyle="#e4f9ff";ctx.lineWidth=l.weight;ctx.stroke();
   }
   const burst=clamp(1-Math.abs(ms-348)/145);
   ctx.globalAlpha=.62*burst;
   const flash=ctx.createRadialGradient(X,Y,1,X,Y,585);
   flash.addColorStop(0,"#fff");flash.addColorStop(.22,"#cdeaffab");flash.addColorStop(1,"#8fb8f000");
   ctx.fillStyle=flash;ctx.fillRect(0,0,W,H);
  }
  function shard(s,t){
   const dist=t*s.speed,angle=s.angle+.7*t;
   const cx=s.cx+dist*Math.cos(angle),cy=s.cy+dist*Math.sin(angle)+445*t*t;
   if(cx< -490||cx>W+490||cy< -490||cy>H+490)return;
   const a=s.spin*t,b=s.tilt*t,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
   ctx.beginPath();
   for(const [x,y] of s.pts){
    const scale=1350/Math.max(400,1350-680*s.depth*t-x*sb);
    ctx.lineTo(cx+(x*cb*ca-y*sa)*scale,cy+(x*cb*sa+y*ca)*scale);
   }
   ctx.closePath();
   const glint=Math.pow(Math.abs(Math.sin(b*1.6+s.angle)),10);
   const g=ctx.createLinearGradient(cx-165,cy-86,cx+155,cy+97);
   g.addColorStop(0,"#ddf9ff");g.addColorStop(.2,"#95c5d9");g.addColorStop(.24,"#162738");
   g.addColorStop(.61,"#44607a");g.addColorStop(.64,"#fff9e7");g.addColorStop(1,"#7aa7bb");
   const fade=clamp(1-t*1.52);
   ctx.globalAlpha=(.44+.4*glint)*fade;ctx.fillStyle=g;ctx.fill();
   ctx.globalAlpha=fade;ctx.strokeStyle="#efffff";ctx.lineWidth=1.35+glint*2;ctx.stroke();
  }
  function render(){
   if(disposed)return;
   if(!canvas.isConnected||!pane.isConnected){stop();return;}
   const ms=Number(clock.currentTime)-wait;
   ctx.clearRect(0,0,W,H);
   if(ms>=0&&ms<495)cracks(ms);
   if(ms>=332){
    const attached=pieces.filter(s=>s.start>ms);
    if(remaining!==attached.length){
     remaining=attached.length;
     pane.style.clipPath=remaining?'path("'+attached.map(s=>s.path).join("")+'")':"inset(100%)";
    }
    for(const s of pieces)if(ms>s.start&&ms<s.start+660)shard(s,(ms-s.start)/1000);
    for(const c of chips){
     const t=(ms-c.t)/1000;
     if(t<0||t>1.4)continue;
     const d=c.r+c.v*t,a=c.a+t*.85,spin=c.spin*t;
     const x=X+Math.cos(a)*d,y=Y+Math.sin(a)*d+395*t*t;
     const u=c.size*Math.sin(spin),v=c.size*Math.cos(spin);
     ctx.globalAlpha=clamp(1.56-t)*(.42+.56*Math.abs(Math.cos(spin*2)));
     ctx.fillStyle=c.spin>0?"#fff2cd":"#daf8ff";
     ctx.beginPath();ctx.moveTo(x-u,y-v);ctx.lineTo(x+u,y+v);ctx.lineTo(x+.38*v,y-.38*u);ctx.fill();
    }
   }
   raf=requestAnimationFrame(render);
  }
  render();
  return stop;
 }
 return {play};
})();
