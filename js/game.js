'use strict';
const W=1280,H=720, canvas=document.querySelector('#arena'),ctx=canvas.getContext('2d'),$=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),lerp=(a,b,t)=>a+(b-a)*t,rand=(a,b)=>a+Math.random()*(b-a);
let roundFormat='best3',roundNumber=1,roundWins=[0,0],matchPhase='fight',finishTimer=0,finishWinner=null,finishLoser=null,awakeningCutscene=0;
const platforms=[{x:0,y:570,w:2400,h:40,main:true},{x:470,y:425,w:220,h:16},{x:1710,y:425,w:220,h:16},{x:1090,y:340,w:220,h:16}];
const movement={run:8.5,air:7.8,groundAccel:1.75,airAccel:.86,groundBrake:.68,airBrake:.975,gravity:.61,fastGravity:1.55,fall:17.5,fastFall:26,jump:-14.8,airJump:-13.5,dashSpeed:17.2,backdashSpeed:13.2,dashFrames:10,dashJump:-10.7,dashJumpSpeed:14.8,dashJumpWindow:11,dashCooldown:19,groundDodge:15,airDodge:13,spotAir:17,groundDodgeCD:57,airDodgeCD:124,wallSlide:2.1,wallJump:-14.1,wallPush:9.4,wallGripLimit:100,wallJumpLimit:3};
const wallEdges=[]; // Arena de luta: sem paredes de borda ou risco de queda no void.
const palette=[{body:'#246e86',accent:'#67ffdc',light:'#e3fff3',dark:'#102c4b',name:'MATHEUS'},{body:'#9e4933',accent:'#ff9c50',light:'#ffe1a6',dark:'#451d39',name:'TREM-BALA'},{body:'#674da4',accent:'#c7a5ff',light:'#f1e7ff',dark:'#2e2154',name:'FAÍSCA II'},{body:'#659341',accent:'#c6ff74',light:'#efffd6',dark:'#34472c',name:'TREM-BALA II'},{body:'#526078',accent:'#b8d7ff',light:'#f0f5ff',dark:'#20283b',name:'DENIBOY'}];

/* Matheus — apresentação visual V0.10. Não altera colisões nem física. */
// V0.18 — duas espadas pintadas diretamente em cada pose do Matheus.
// O pivô permanece no corpo, independentemente do comprimento das lâminas.
const matheusSheets={
 idle:{src:'lutadores/Matheus/Armed_IdleWalk_V017.png',count:6,row:0,cycle:[0,1,2,3,4,5],height:118,bodyHeight:316,floor:339,anchors:[107,103,103,106,106,106]},
 walk:{src:'lutadores/Matheus/Armed_IdleWalk_V017.png',count:6,row:1,cycle:[0,1,2,3,4,5],height:118,bodyHeight:320,floor:342,anchors:[110,111,112,111,112,113]},
 run:{src:'lutadores/Matheus/Armed_Run_V017.png',count:12,cycle:[0,1,2,3,4,5,6,7,8,9,10,11],height:113,bodyHeight:322,floor:345,anchors:[130,133,131,132,136,136,131,133,131,131,132,132]},
 jump:{src:'lutadores/Matheus/Armed_Jump_V017.png',count:12,height:118,bodyHeight:306,floor:343,anchors:[124,126,130,129,131,139,141,132,125,124,123,124],paleBackground:true,trimEdge:true},
 jumpMoving:{src:'lutadores/Matheus/Armed_JumpMoving_V017.png',count:12,height:118,bodyHeight:294,floor:344,anchors:[118,123,125,125,125,120,126,116,115,112,117,125]},
 dashBrake:{src:'lutadores/Matheus/Armed_DashBrake_V017.png',count:12,height:118,bodyHeight:300,floor:342,anchors:[120,104,139,135,148,131,104,105,105,104,105,109],map:[0,1,1,5,5,5,9,9,9,10,10,11]},
 // Seis ataques de chão e duas sequências adicionais para as ações aéreas já existentes.
 attackNeutral:{src:'lutadores/Matheus/Attack_Up_V018.png',count:12,height:118,bodyHeight:293,floor:343,absoluteAnchors:[132,508,858,1230,1583,1936,133,501,868,1210,1574,1938]},
 attackSide:{src:'lutadores/Matheus/Attack_Side_V018.png',count:12,height:118,bodyHeight:315,floor:341,absoluteAnchors:[115,494,838,1200,1584,1933,116,534,845,1216,1601,1934],connected:true},
 attackDown:{src:'lutadores/Matheus/Attack_Down_V018.png',count:12,height:118,bodyHeight:316,floor:336,absoluteAnchors:[118,482,844,1214,1565,1929,118,495,826,1189,1559,1930],cuts:[[0,362,724,1086,1448,1810,2172],[0,362,695,1028,1409,1809,2172]]},
 attackAir:{src:'lutadores/Matheus/Attack_Air_V018.png',count:12,height:107,bodyHeight:280,floor:344,absoluteAnchors:[143,513,882,1247,1604,1955,146,508,859,1208,1565,1951],airBackground:true,trimEdge:true}

};
// O golpe lateral tem espadas que ultrapassam a célula nominal.
 // Isola as seis silhuetas conectadas de cada linha, preservando os punhos
 // e os comprimentos das duas lâminas sem cortar as poses vizinhas.
function extractMatheusAttackRows(image,sheet){
 const w=image.width,frames=[];
 for(let row=0;row<2;row++){
  const y0=Math.round(image.height*row/2),h=Math.round(image.height*(row+1)/2)-y0;
  const source=document.createElement('canvas');source.width=w;source.height=h;
  const sc=source.getContext('2d',{willReadFrequently:true});sc.drawImage(image,0,y0,w,h,0,0,w,h);
  const pixels=sc.getImageData(0,0,w,h).data,size=w*h,labels=new Int32Array(size),queue=new Int32Array(size),parts=[];
  let id=0;
  for(let seed=0;seed<size;seed++){
   if(labels[seed]||pixels[seed*4+3]<=145)continue;
   let head=0,tail=1,minX=w,maxX=0;labels[seed]=++id;queue[0]=seed;
   while(head<tail){
    const p=queue[head++],x=p%w,y=(p/w)|0;minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    const add=n=>{if(!labels[n]&&pixels[n*4+3]>145){labels[n]=id;queue[tail++]=n}};
    if(x>0)add(p-1);if(x<w-1)add(p+1);if(y>0)add(p-w);if(y<h-1)add(p+w);
   }
   parts.push({id,minX,maxX,size:tail});
  }
  const poses=parts.sort((a,b)=>b.size-a.size).slice(0,6).sort((a,b)=>a.minX-b.minX);
  if(poses.length!==6||poses.some(b=>b.size<5000))throw new Error('Poses laterais não identificadas');
  for(let n=0;n<6;n++){
   const b=poses[n],left=Math.max(0,b.minX-2),right=Math.min(w,b.maxX+3),sw=right-left;
   const frame=document.createElement('canvas');frame.width=sw;frame.height=h;
   const c=frame.getContext('2d'),out=c.createImageData(sw,h);
   for(let y=0;y<h;y++)for(let x=0;x<sw;x++){
    const gx=left+x,p=y*w+gx,d=p*4,o=(y*sw+x)*4;
    const fringe=!labels[p]&&pixels[d+3]>100&&((gx>0&&labels[p-1]===b.id)||(gx<w-1&&labels[p+1]===b.id)||(y>0&&labels[p-w]===b.id)||(y<h-1&&labels[p+w]===b.id));
    if(labels[p]===b.id||fringe){
     out.data[o]=pixels[d];out.data[o+1]=pixels[d+1];out.data[o+2]=pixels[d+2];out.data[o+3]=clamp((pixels[d+3]-100)*255/135,0,255);
    }
   }
   c.putImageData(out,0,0);frames.push({image:frame,sw,sh:h,anchorX:sheet.absoluteAnchors[row*6+n]-left});
  }
 }
 return frames;
}
function extractArmedMatheus(image,sheet){
 if(sheet.connected)return extractMatheusAttackRows(image,sheet);
 const cw=image.width/6,ch=image.height/2,frames=[];
 for(let i=0;i<sheet.count;i++){
  const n=sheet.map?sheet.map[i]:i;
  const row=sheet.row??Math.floor(n/6),col=n%6;
  const left=sheet.cuts?.[row]?.[col]??Math.round(col*cw);
  const right=sheet.cuts?.[row]?.[col+1]??Math.round((col+1)*cw);
  const top=Math.round(row*ch),bottom=Math.round((row+1)*ch),w=right-left,h=bottom-top;
  const frame=document.createElement('canvas');frame.width=w;frame.height=h;
  const c=frame.getContext('2d',{willReadFrequently:true});c.drawImage(image,left,top,w,h,0,0,w,h);
  const pixels=c.getImageData(0,0,w,h),data=pixels.data;
  if(sheet.airBackground||sheet.paleBackground){
   // O fundo branco dos sprites antigos era lido como alpha opaco e virava
   // uma placa branca durante o pulo. Remove branco conectado às bordas,
   // mas mantém brilhos brancos internos nas lâminas e no personagem.
   const size=w*h,seen=new Uint8Array(size),queue=new Int32Array(size);
   const isBackdrop=p=>{
    const k=p*4,r=data[k],g=data[k+1],b=data[k+2];
    return Math.min(r,g,b)>218&&Math.max(r,g,b)-Math.min(r,g,b)<34;
   };
   let first=0,last=0;
   const seed=p=>{if(p>=0&&p<size&&!seen[p]&&isBackdrop(p)){seen[p]=1;queue[last++]=p}};
   for(let x=0;x<w;x++){seed(x);seed((h-1)*w+x)}
   for(let y=0;y<h;y++){seed(y*w);seed(y*w+w-1)}
   while(first<last){
    const p=queue[first++],x=p%w,y=(p/w)|0;
    seed(x>0?p-1:-1);seed(x<w-1?p+1:-1);
    seed(y>0?p-w:-1);seed(y<h-1?p+w:-1);
   }
   for(let p=0;p<size;p++)if(seen[p])data[p*4+3]=0;
   // A folha aérea também tem pequenos fragmentos da grade: mantém a
   // silhueta principal após retirar o fundo, sem apagar os detalhes brancos.
   if(sheet.airBackground){
    const keep=new Uint8Array(size),visited=new Uint8Array(size);let best=[];
    for(let p=0;p<size;p++){
     if(visited[p]||data[p*4+3]<24)continue;
     let head=0,tail=1;queue[0]=p;visited[p]=1;
     while(head<tail){
      const q=queue[head++],x=q%w,y=(q/w)|0;
      const add=n=>{if(!visited[n]&&data[n*4+3]>=24){visited[n]=1;queue[tail++]=n}};
      if(x>0)add(q-1);if(x<w-1)add(q+1);if(y>0)add(q-w);if(y<h-1)add(q+w);
     }
     if(tail>best.length)best=queue.slice(0,tail);
    }
    for(const p of best)keep[p]=1;
    for(let p=0;p<size;p++)if(!keep[p])data[p*4+3]=0;
   }
  }else{
   for(let k=3;k<data.length;k+=4)data[k]=clamp((data[k]-100)*255/135,0,255);
  }
  if(sheet.trimEdge){
   // As folhas de salto foram exportadas com um contorno branco tipo adesivo.
   // Remove só a primeira camada externa do recorte, preservando os detalhes internos.
   const edgeSize=w*h,edge=new Uint8Array(edgeSize);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=y*w+x;if(data[p*4+3]===0)continue;
    let border=false;
    for(let dy=-1;dy<=1&&!border;dy++)for(let dx=-1;dx<=1;dx++){
     if(dx===0&&dy===0)continue;
     const nx=x+dx,ny=y+dy;
     if(nx<0||ny<0||nx>=w||ny>=h||data[(ny*w+nx)*4+3]===0){border=true;break}
    }
    if(border)edge[p]=1;
   }
   for(let p=0;p<edgeSize;p++)if(edge[p])data[p*4+3]=0;
  }
  c.putImageData(pixels,0,0);
  const anchorX=sheet.absoluteAnchors?sheet.absoluteAnchors[n]-left:sheet.anchors[n]*w/362;
  frames.push({image:frame,sw:w,sh:h,anchorX});
 }
 return frames;
}
for(const sheet of Object.values(matheusSheets)){
 sheet.image=new Image();sheet.ready=false;sheet.frames=[];
 sheet.image.onload=()=>{
  try{sheet.frames=extractArmedMatheus(sheet.image,sheet);sheet.ready=true;if(typeof refreshMatheusPortrait==='function')refreshMatheusPortrait()}
  catch(err){console.warn('Matheus:',sheet.src,err)}
 };
 sheet.image.src=sheet.src;
}
function updateMatheusAnimation(p){
 if((p.fighterId??p.i)!==0)return;
 const speed=Math.abs(p.vx||0),a=p.visualAnim||(p.visualAnim={mode:'idle',phase:0,time:0,air:0});
 const next=!p.ground?'jump':speed>(a.mode==='run'?3.5:5.1)?'run':speed>.75?'walk':'idle';
 const wasAir=a.mode==='jump';
 if(next==='jump'){
  const newRise=p.vy<-10&&(a.lastVy??0)>p.vy+5;
  if(!wasAir||newRise){a.jumpMoving=speed>2.5;a.jumpStartVy=p.vy;a.air=0;}
  a.landing=0;
 }else if(wasAir){a.landing=speed>3.5?5:8;a.landingTotal=a.landing;}
 else if(a.landing>0)a.landing--;
 if(next!==a.mode){
  const stride=(a.mode==='walk'||a.mode==='run')&&(next==='walk'||next==='run');
  if(!stride)a.phase=0;
  a.mode=next;a.time=0;a.air=0;
 }else a.time++;
 if(next==='jump'){
  if(p.vy<-10&&(a.lastVy??0)>p.vy+5)a.air=0;else a.air++;
 }else if(next==='walk'||next==='run'){
  // Fase acumulada pela distância realmente percorrida, não por um relógio fixo.
  const length=next==='run'?210:180;
  a.phase=(a.phase+speed/length)%1;
 }
 // Seleção apenas visual: não muda o dash, a inércia ou os controles.
 const canGroundAnim=p.ground&&!p.attack&&!p.stun&&!p.dodge;
 const lastSpeed=a.lastSpeed??0;
 const dashing=canGroundAnim&&(p.dash>0||(a.lastDash===1&&p.dash===0&&speed>3.5));
 a.dashFrame=null;
 if(dashing){
  const dashProgress=clamp((movement.dashFrames-1-p.dash)/(movement.dashFrames-1),0,1);
  const frame=Math.min(5,Math.floor(dashProgress*6));
  a.dashFrame=p.dashDir!==p.facing?6+frame:frame;
  a.brakeAge=null;
 }else if(canGroundAnim){
  const slowing=speed<lastSpeed-.2&&(p.diX===0||(p.diX&&Math.sign(p.vx)!==p.diX));
  const reversing=p.diX&&Math.sign(p.vx)!==p.diX;
  if(slowing&&lastSpeed>=4&&a.brakeAge==null){
   a.brakeAge=0;a.brakeFacing=Math.sign(p.vx)||p.facing;
  }else if(a.brakeAge!=null){
   if((p.diX&&!reversing)||a.brakeAge>=5)a.brakeAge=null;
   else a.brakeAge++;
  }
 }else a.brakeAge=null;
 a.lastDash=p.dash;a.lastSpeed=speed;
 a.lastVy=p.vy;
 // Suavização visual independente da física, com apoio dos pés no chão.
 const targetLean=p.ground?clamp((p.vx||0)*(p.facing||1)*.018,-.20,.20):clamp(-(p.vy||0)*.005,-.09,.09);
 a.lean=(a.lean||0)+(targetLean-(a.lean||0))*.18;
 const targetStride=p.ground&&!p.attack&&!p.dodge?clamp(speed/6,0,1):0;
 a.stride=(a.stride||0)+(targetStride-(a.stride||0))*.22;
 if(!p.ground){a.landSquash=0;a.lastAirVy=p.vy||0;}
 else if(wasAir)a.landSquash=clamp(Math.abs(a.lastAirVy||0)/18,.25,1);
 else a.landSquash=(a.landSquash||0)*.76;
}
// Impulso, subida, ápice, queda e contato usam a velocidade física existente.
function jumpFrame(p,a){
 const vy=p.vy||0;
 if(vy<-3){
  if(a.air<=1)return 0;
  if(a.air<=3)return 1;
  const rising=clamp((vy-(a.jumpStartVy??-14.8))/Math.max(1,-3-(a.jumpStartVy??-14.8)),0,1);
  return rising<.35?2:rising<.70?3:4;
 }
 if(vy<0)return 5;
 if(vy<3)return 6;
 if(vy<7)return 7;
 if(vy<12)return 8;
 return 9;
}
// A animação lê os tempos do golpe existente; não muda a simulação.
function matheusAttackPose(p){
 const a=p.attack;if(!a)return null;
 let sheet,offset=a.kind==='heavy'?6:0;
 if(a.air&&a.dir!=='side'){
  sheet=matheusSheets.attackAir;offset=a.dir==='down'||a.dir==='groundPound'?6:0;
 }else{
  sheet=a.dir==='down'||a.dir==='groundPound'?matheusSheets.attackDown:a.dir==='neutral'||a.dir==='recovery'?matheusSheets.attackNeutral:matheusSheets.attackSide;
 }
 if(!sheet.ready)return null;
 const start=Math.max(1,a.start),active=Math.max(1,a.active),end=Math.max(1,a.end);
 let f,stage,progress;
 if(a.t<a.start){
  stage='windup';progress=clamp(a.t/start,0,1);
  f=Math.min(2,Math.floor(progress*3));
 }else if(a.t<a.start+a.active){
  stage='active';progress=clamp((a.t-a.start)/active,0,1);
  f=3+(progress<.46?0:1);
 }else{
  stage='recovery';progress=clamp((a.t-a.start-a.active)/end,0,1);
  f=progress<.22?4:5;
 }
 return {sheet,index:offset+f,stage,progress};
}
// A arma ganha peso com o corpo: recolhe, acelera atravessando o alvo e
// continua um pouco além do corte antes de retornar à guarda.
function matheusAttackMotion(a){
 const heavy=a.kind==='heavy',power=heavy?1.18:.82;
 const direction=a.dir==='neutral'||a.dir==='recovery' ? -.82 :
  a.dir==='down'||a.dir==='groundPound' ? 1.12 : 1;
 const lean=.082*power*direction;
 const start=Math.max(1,a.start),active=Math.max(1,a.active),end=Math.max(1,a.end);
 const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
 const easeOut=t=>1-Math.pow(1-clamp(t,0,1),3);
 let angle=0,x=0,y=0,sx=1,sy=1;
 if(a.t<a.start){
  const t=smooth(a.t/start);
  angle=-lean*.72*t;x=-2.8*t;y=1.8*t;
  sx=1-.012*t;sy=1+.022*t;
 }else if(a.t<a.start+a.active){
  const t=easeOut((a.t-a.start)/active);
  angle=lerp(-lean*.72,lean*1.08,t);
  x=lerp(-2.8,4.6,t);y=lerp(1.8,-2.8,t);
  sx=lerp(.988,1.022,t);sy=lerp(1.022,.978,t);
 }else{
  const t=(a.t-a.start-a.active)/end,settle=1-smooth(t);
  const rebound=Math.sin(Math.min(1,t*1.7)*Math.PI)*.9*(1-t);
  angle=lean*.72*settle+rebound*.018;
  x=4.1*settle;y=-2.3*settle+rebound;
  sx=1+.012*settle;sy=1-.012*settle;
 }
 return {angle,x,y,sx,sy};
}
function drawMatheus(c,p,portrait=false){
 const a=p.visualAnim||{mode:p.ground?'idle':'jump',phase:0,time:0,air:0};
 let sheet=matheusSheets[portrait?'idle':a.mode],index=0;
 const attackPose=!portrait?matheusAttackPose(p):null;
 if(portrait)index=0;
 else if(attackPose){sheet=attackPose.sheet;index=attackPose.index;}
 else if(a.dashFrame!=null&&matheusSheets.dashBrake.ready){
  sheet=matheusSheets.dashBrake;index=a.dashFrame;
 }else if(a.mode==='jump'||a.landing>0){
  sheet=matheusSheets[a.jumpMoving?'jumpMoving':'jump'];
  index=a.mode==='jump'?jumpFrame(p,a):a.landing>a.landingTotal*.45?10:11;
 }else if(a.brakeAge!=null&&matheusSheets.dashBrake.ready){
  sheet=matheusSheets.dashBrake;index=6+Math.min(5,a.brakeAge);
 }else if(a.mode==='idle'){const idleFlow=[0,1,2,3,4,5,4,3,2,1];index=idleFlow[Math.floor(a.time/9)%idleFlow.length];}
 else if(sheet.cycle)index=sheet.cycle[Math.floor(a.phase*sheet.cycle.length)%sheet.cycle.length];
 if(!sheet.ready||!sheet.frames[index]){
  sheet=matheusSheets.idle;index=0;
  if(!sheet.ready)return false;
 }
 const b=sheet.frames[index],scale=(portrait?64:sheet.height)/(sheet.bodyHeight*b.sh/362);
 const motion=!portrait&&attackPose?matheusAttackMotion(p.attack):null;
 const idleT=!portrait&&!attackPose&&a.mode==='idle'?a.time/60:0;
 const idleMotion=idleT?{x:Math.sin(idleT*1.8)*.8,y:Math.sin(idleT*2.25)*.9,angle:Math.sin(idleT*1.8)*.034,scale:1+Math.sin(idleT*2.25)*.003}:null;
 c.save();
 if(!portrait){
  const stride=a.stride||0,cycle=(a.phase||0)*Math.PI*2;
  const bob= Math.sin(cycle*2)*1.5*stride;
  const sway=Math.sin(cycle)*.035*stride;
  const squash=clamp(a.landSquash||0,0,1)*.12;
  // Gira em torno dos pés para manter o contato visual com o piso.
  c.translate(0,30+bob);
  c.rotate((a.lean||0)+sway);
  c.scale(1+squash*.45,1-squash);
  c.translate(0,-30);
 }
 if(!portrait&&sheet===matheusSheets.dashBrake&&a.dashFrame==null&&a.brakeFacing&&a.brakeFacing!==p.facing)c.scale(-1,1);
 if(motion||idleMotion){
  // O pivô fica no centro do tronco; as espadas acompanham o corpo sem deslizar os pés.
  const m=motion||{x:idleMotion.x,y:idleMotion.y,angle:idleMotion.angle,sx:idleMotion.scale,sy:idleMotion.scale};
  c.translate(m.x,m.y);
  c.translate(0,-42);c.rotate(m.angle);c.scale(m.sx,m.sy);c.translate(0,42);
 }
 // O rastro é desenhado atrás da arte; as lâminas ficam sempre nítidas à frente.
 if(attackPose)drawMatheusSlash(c,p.attack,attackPose);
 c.drawImage(b.image,-b.anchorX*scale,(portrait?0:30)-sheet.floor*b.sh/362*scale,b.sw*scale,b.sh*scale);
 c.restore();return true;
}
const keys=new Set(),pressed=new Set(),bindings=[['KeyA','KeyD','KeyW','KeyS','Mouse0','Mouse2','ShiftLeft','Space'],['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyK','KeyL','Semicolon','ShiftRight']];
let players=[],particles=[],rings=[],floaters=[],gameTime=0,frame=0,mode='cpu',state='menu',countdown=0,hitStop=0,shake=0,toastTime=0,muted=false,ac=null,winner=null,finisherAction=null;
const camera={x:1200,y:390,z:.78,screenY:398};
const STAGE_WIDTH=platforms[0].x+platforms[0].w;
const STAGE_LEFT=platforms[0].x+22,STAGE_RIGHT=STAGE_WIDTH-22;
function cameraTarget(fighters){
 const live=fighters.filter(p=>!p.out&&!p.respawn);
 if(!live.length)return {x:1200,y:390,z:.78};
 // Câmera de fighting game: zoom fixo, altura travada e acompanhamento horizontal do centro dos lutadores.
 const midpoint=live.length===1?live[0].x:(live[0].x+live[1].x)/2;
 const halfView=W/(2*camera.z);
 return {x:clamp(midpoint,halfView,STAGE_WIDTH-halfView),y:390,z:.78};
}
function updateCamera(dt=1000/60){
 if(state==='paused')return;
 const target=state==='menu'?{x:1200,y:390,z:.78}:cameraTarget(players);
 const pan=1-Math.pow(.82,Math.min(dt,50)/(1000/60));
 camera.x=lerp(camera.x,target.x,pan);
 camera.y=390;
 camera.z=.78;
}
function worldToScreen(x,y){return {x:W/2+(x-camera.x)*camera.z,y:camera.screenY+(y-camera.y)*camera.z}}
const bg=document.createElement('canvas');bg.width=W;bg.height=H;const bc=bg.getContext('2d');
function path(c,pts,fill,stroke,width=1){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.lineJoin='round';c.stroke()}}
function round(c,x,y,w,h,r,fill,stroke,l=2){c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=l;c.stroke()}}
function circle(c,x,y,r,fill,stroke,l=2){c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=l;c.stroke()}}
function line(c,x,y,X,Y,color,w){c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function background(){
 const g=bc.createLinearGradient(0,0,0,H);g.addColorStop(0,'#101c3b');g.addColorStop(.6,'#365b80');g.addColorStop(1,'#c68897');bc.fillStyle=g;bc.fillRect(0,0,W,H);
 let seed=894, r=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 const glow=bc.createRadialGradient(640,295,30,640,295,455);glow.addColorStop(0,'#f8b8a16b');glow.addColorStop(1,'#a6e6fe00');bc.fillStyle=glow;bc.fillRect(0,0,W,H);
 circle(bc,640,260,115,'#dfb9b76b');circle(bc,640,260,109,'#eac6c641');
 for(let i=0;i<120;i++){let x=r()*W,y=r()*445;circle(bc,x,y,r()*1.6+.2,'#cfebff'+(r()>.8?'aa':'44'))}
 for(let k=0;k<3;k++){let base=550+k*55,color=['#354c73','#263858','#1e2c49'][k];for(let x=-45;x<W;){let w=25+r()*95,h=45+r()*(k===0?200:135);bc.fillStyle=color;bc.fillRect(x,base-h,w,h+H-base);if(r()>.6){bc.fillRect(x+w*.4,base-h-20,w*.15,20);line(bc,x+w*.48,base-h-20,x+w*.48,base-h-38,color,2)}for(let wy=base-h+10;wy<base-8;wy+=15){for(let wx=x+7;wx<x+w-5;wx+=12){if(r()>.65){bc.fillStyle=k===2?'#e4b39045':'#a0c8e234';bc.fillRect(wx,wy,4,6)}}}x+=w+4+r()*10}}
 // atmospheric horizontal ribbons and rail lines
 for(let i=0;i<13;i++){let y=375+r()*320,x=r()*W;const q=bc.createLinearGradient(x-180,y,x+180,y);q.addColorStop(0,'#d4f7ff00');q.addColorStop(.5,'#c7dcff1f');q.addColorStop(1,'#d4f7ff00');bc.fillStyle=q;bc.fillRect(x-180,y,360,2+r()*5)}
 path(bc,[[0,550],[220,574],[485,660],[W,669],[W,720],[0,720]],'#101b35aa');
 for(let k=0;k<4;k++)line(bc,0,620+k*20,1280,690+k*7,'#7290af22',2);
 // giant ring architecture
 bc.strokeStyle='#9eb8d029';bc.lineWidth=4;bc.beginPath();bc.ellipse(640,358,505,225,-.08,Math.PI,2*Math.PI);bc.stroke();
}
background();
function scenery(c){const dx=clamp((640-camera.x)*.065,-36,36),dy=clamp((390-camera.y)*.045,-20,20);c.drawImage(bg,-40+dx,-24+dy,W+80,H+48); // moving hover traffic
 for(let i=0;i<5;i++){let x=((frame*(.35+i*.12)+i*317)%1500)-110,y=374+i*46;line(c,x-50,y,x,y,'#b3f9ff40',2);round(c,x,y-3,32,5,2,'#a6dae289');}
}
function stage(c){
 platforms.forEach(p=>{
  const {x,y,w,main}=p;
  const h=main?H-y+80:20;
  const grad=c.createLinearGradient(0,y,0,y+h);
  grad.addColorStop(0,'#485973');grad.addColorStop(.22,'#273b59');grad.addColorStop(1,'#111a31');
  if(main){
   // Chão contínuo: a face sólida preenche até o rodapé da arena,
   // sem silhueta oca, fendas laterais ou aparência de plataforma suspensa.
   c.fillStyle=grad;c.fillRect(x,y,w,H-y+180);
   // Piso largo de arena, com placas e extremidades estruturais visíveis.
   c.fillStyle='#52677f';c.fillRect(x,y,w,9);
   line(c,x,y+9,x+w,y+9,'#a8bdc9',3);
   for(const edge of [x,x+w]){const dir=edge===x?1:-1;path(c,[[edge,y],[edge+dir*34,y],[edge+dir*34,y+74],[edge,y+94]],'#263b55','#8ba2b5',3);line(c,edge+dir*8,y+18,edge+dir*8,y+76,'#5debe4',3);}
   for(let xx=x+24;xx<x+w-20;xx+=120){line(c,xx,y+28,xx+70,y+28,'#5debe433',2);line(c,xx+12,y+52,xx+98,y+52,'#8ea4bd35',2);line(c,xx+22,y+78,xx+82,y+78,'#8ea4bd20',2);}
   round(c,x+w/2-88,y+22,176,20,4,'#0e2239','#71899e',1);
   c.fillStyle='#c5e1e5';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText('NIMBUS  //  ARENA',x+w/2,y+36);
  }else{
   path(c,[[x,y],[x+w,y],[x+w+6,y+10],[x+w-19,y+h],[x+19,y+h],[x-6,y+10]],grad,'#0c182e',4);
   line(c,x+2,y,x+w-2,y,'#e0e6d7',5);line(c,x+7,y+6,x+w-7,y+6,'#7b8e9b',3);
   for(let xx=x+16;xx<x+w-15;xx+=44)line(c,xx,y+12,xx+13,y+12,'#52647e',2);
   round(c,x+13,y+h-7,Math.min(67,w/4),4,2,'#5debe4');
   round(c,x+w-Math.min(67,w/4)-13,y+h-7,Math.min(67,w/4),4,2,'#5debe4');
  }
 });
}
// Ferramentas de laboratório: estado separado da partida normal.
const lab={bot:'still',damage:0,hitbox:false,hurtbox:false,frozen:false,steps:0,ticks:0,lastHit:null};
function moveLabel(a){
 const dir={neutral:'Neutro',side:'Lateral',down:'Inferior',recovery:'Ascendente',groundPound:'Descendente'}[a.dir];
 return (a.kind==='light'?'Leve':'Forte')+' '+dir+(a.air?' · aéreo':'');
}
function syncLab(){
 $('lab').hidden=mode!=='training'||state==='menu';
 $('labFreeze').textContent=lab.frozen?'Continuar · F7':'Congelar · F7';
 $('labStatus').textContent=(lab.frozen?'Congelado':'Simulação ativa')+' · quadro '+lab.ticks;
}
function updateLab(){
 if(mode!=='training')return;
 syncLab();
 const data=lab.lastHit,p=players[0],q=players[1],a=p?.attack;
 const attackInfo=a?'Golpe atual: '+moveLabel(a)+' '+a.t+'/'+(a.start+a.active+a.end)+'f\n':'';
 const botInfo=q?'Bot: '+Math.round((1000-Math.max(0,q.health))/10)+'% de dano recebido · stun '+q.stun+'f · esquiva '+q.dodgeCD+'f\n':'';
 const cd=(kind,dir)=>p?.moveLocks[(p.ground?'ground':'air')+':'+kind+':'+dir]||0;
 const cooldownInfo=p?'Recarga leve ('+(p.ground?'chão':'ar')+'): N '+cd('light','neutral')+'f · L '+cd('light','side')+'f · B '+cd('light','down')+'f\n':'';
 let value=attackInfo+botInfo+cooldownInfo;
 if(data){
  value+=data.kind+' · '+data.combo+' golpes · '+data.total+' de dano\n';
  value+='Último: '+data.move+' · '+data.damage+' dmg · força '+data.force+'\n';
  value+='Janela livre: '+data.gap+'f · esquiva disponível: '+data.dodgeGap+'f\n';
  value+='Preparação '+data.start+'f · ativo '+data.active+'f\n';
  value+='Recuperação: '+data.hitEnd+'f acerto / '+data.missEnd+'f erro · stun '+data.stun+'f\n';
  value+='Recarga do mesmo golpe após recuperação: '+data.hitLock+'f acerto / '+data.missLock+'f erro';
 }else value+='Acerte o adversário para ver os dados.';
 $('labReadout').textContent=value;
}
function placeLabFighters(){
 players=[makePlayer(0),makePlayer(1)];
 for(let i=0;i<2;i++){const p=players[i];p.fighterId=selectedFighters[i]??i;p.x=i?670:570;p.y=platforms[0].y-30;p.ground=true;p.platform=platforms[0];}
 players[1].health=1000*(1-lab.damage/100);lab.lastHit=null;particles=[];rings=[];floaters=[];hitStop=0;shake=0;
 buildHUD();updateHUD();updateLab();
}
function toggleLabFreeze(){
 if(mode!=='training'||state!=='playing')return;
 lab.frozen=!lab.frozen;lab.steps=0;pressed.clear();syncLab();canvas.focus();
}
function stepLab(){
 if(mode!=='training'||state!=='playing')return;
 lab.frozen=true;lab.steps=Math.min(60,lab.steps+1);syncLab();canvas.focus();
}
$('labBot').onchange=e=>{lab.bot=e.target.value;canvas.focus()};
$('labDamage').onchange=e=>{lab.damage=clamp(Math.round(Number(e.target.value)||0),0,100);e.target.value=lab.damage;if(mode==='training'&&state!=='menu')placeLabFighters();canvas.focus()};
$('labHitbox').onchange=e=>{lab.hitbox=e.target.checked;canvas.focus()};
$('labHurtbox').onchange=e=>{lab.hurtbox=e.target.checked;canvas.focus()};
$('labReset').onclick=()=>{if(mode==='training'&&state!=='menu')placeLabFighters();canvas.focus()};
$('labFreeze').onclick=toggleLabFreeze;$('labStep').onclick=stepLab;
function drawLabBoxes(c){
 if(mode!=='training'||state==='menu')return;
 c.save();c.lineWidth=2;
 for(const p of players){
  if(p.out||p.respawn)continue;
  if(lab.hurtbox){c.fillStyle='#54e5a221';c.strokeStyle='#54e5a2';c.fillRect(p.x-22,p.y-30,44,60);c.strokeRect(p.x-22,p.y-30,44,60);}
  if(lab.hitbox&&p.attack){
   const a=p.attack,b=hitbox(p),active=a.t>=a.start&&a.t<a.start+a.active;
   c.strokeStyle=active?'#ffbd66':'#9e92b5';c.fillStyle=active?'#ffac403b':'#907ca315';
   c.fillRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);c.strokeRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);
  }
 }
 c.restore();
}

function spawnX(i){return i===0?820:1580}
function makePlayer(i){return {i,fighterId:i%palette.length,airTime:0,x:spawnX(i),y:425,vx:0,vy:0,facing:i%2===0?1:-1,health:1000,stocks:1,roundsWon:0,awakened:false,transformGlow:0,finisherDazed:false,ground:false,platform:null,jumps:2,airActions:3,recovery:false,recoveryUsed:false,gcWindow:0,chaseWindow:0,chaseDodge:false,drop:0,stun:0,attack:null,cooldown:0,dodge:0,dodgeCD:0,inv:0,respawn:0,out:false,flash:0,run:0,animMode:'idle',animTime:0,combo:0,comboT:0,moveLocks:Object.create(null),attackBuffer:null,chain:null,lockedHits:0,holdDodgeArmed:false,lastHitSerial:0,lastDodgeAt:-999,botDodgeSerial:-1,aiWait:0,aiAttack:0,trail:[],active:true,buffer:0,dash:0,dashCD:0,dashWindow:0,dashDir:0,dashJump:0,sprint:false,wall:0,wallGrip:0,wallUsed:0,wallLock:0,wallContact:0,fastFall:false,jumpBuffer:0,dodgeBuffer:0,downFrames:0}}
function fighterPalette(p){return palette[p.fighterId??p.i]||palette[p.i]||palette[0]}
function team(p){return p.i}function enemies(p,q){return p!==q}function teamColor(p){return fighterPalette(p).accent}
function damageColor(d){const stops=[[0,[255,255,255]],[50,[255,255,0]],[100,[255,153,0]],[150,[255,0,0]],[200,[191,0,0]],[250,[140,0,0]],[300,[74,0,0]]];d=Math.max(0,d);for(let i=1;i<stops.length;i++){if(d<=stops[i][0]){let [a,c]=stops[i-1],[b,e]=stops[i],t=clamp((d-a)/(b-a),0,1);return 'rgb('+c.map((n,j)=>Math.round(lerp(n,e[j],t))).join(',')+')'}}return 'rgb(74,0,0)'}
function fighterShortName(p){return (['MAT','TRB','FAI','TB2','DEN'][p.fighterId??p.i]||String(fighterPalette(p)?.name||'???').replace(/[^A-Za-zÀ-ÿ]/g,'').slice(0,3).toUpperCase())}
function refreshMatheusPortrait(){
 for(const p of players){if((p.fighterId??p.i)!==0)continue;const pc=$('portrait'+p.i);if(!pc)continue;const c=pc.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,pc.width,pc.height);c.save();c.translate(36,55);c.scale(1.12,1.12);drawFighter(c,{...p,x:0,y:0,facing:1},true);c.restore();}
}
function buildHUD(){
 const r=$('roster');r.innerHTML='';
 [...players].sort((a,b)=>a.i-b.i).forEach(p=>{
  const d=document.createElement('div');d.className='combat-card';d.id='card'+p.i;d.style.setProperty('--team',teamColor(p));
  d.innerHTML='<div class="tag">'+fighterShortName(p)+'</div><div class="portrait"><canvas id="portrait'+p.i+'" width="72" height="72"></canvas></div><div class="stocks" id="stocks'+p.i+'"></div>';
  r.append(d);
  let c=$('portrait'+p.i).getContext('2d');c.translate(36,55);c.scale(1.12,1.12);drawFighter(c,{...p,x:0,y:0,facing:p.i%2?-1:1},true);
 });
}
function reset(m=mode){mode=m;players=Array.from({length:2},(_,i)=>{const p=makePlayer(i);p.fighterId=selectedFighters[i%2]??i%palette.length;return p});particles=[];rings=[];floaters=[];gameTime=0;winner=null;finisherAction=null;roundNumber=1;roundWins=[0,0];matchPhase='fight';finishTimer=0;finishWinner=null;finishLoser=null;awakeningCutscene=0;Object.assign(camera,cameraTarget(players));state='playing';countdown=m==='training'?0:160;updateMatchInfo();lab.frozen=false;lab.steps=0;lab.ticks=0;lab.lastHit=null;hitStop=0;shake=0;keys.clear();pressed.clear();$('overlay').hidden=true;$('pause').textContent='Pausar';$('modeLabel').textContent=({local:'DUELO LOCAL',training:'TREINO',cpu:'1V1 · CPU'})[m]||'DUELO 1V1';if(m==='training')placeLabFighters();else{buildHUD();updateHUD()}syncLab();canvas.focus();showToast(m==='training'?'TREINO':'PREPARAR!',55)}
function updateHUD(){players.forEach(p=>{const c=$('card'+p.i);if(!c)return;c.classList.toggle('eliminated',p.out)});$('clock').textContent='';}
function updateMatchInfo(){const el=$('roundFormatLabel');if(!el)return;el.textContent=mode==='training'?'TREINO LIVRE':({best1:'MELHOR DE 1',best3:'MELHOR DE 3',best5:'MELHOR DE 5'}[roundFormat]||'MELHOR DE 3');}

function showToast(s,t=62){$('toast').textContent=s;$('toast').classList.add('show');toastTime=t}
let menuBackAction=null;
function menuPage(title,sub,items,hint='',screen='sub'){
 state='menu';syncLab();$('overlay').dataset.screen=screen;$('overlay').hidden=false;
 $('modalTitle').textContent=title;$('modalSub').hidden=!sub;$('modalSub').textContent=sub;
 $('modalHint').textContent=hint;$('modalHint').hidden=!hint;$('modeButtons').innerHTML='';
 $('menuSound').textContent=muted?'Som desligado':'Som ligado';
 menuBackAction=null;
 items.forEach(([label,detail,action,meta={}],i)=>{
  const b=document.createElement('button');b.type='button';b.className='menu-card';
  if(meta.featured||(!meta.back&&i===0&&screen!=='home'&&!meta.pending))b.classList.add('featured');
  if(meta.pending)b.classList.add('pending');
  if(meta.back){b.classList.add('menu-back');menuBackAction=action}
  const icon=document.createElement('span');icon.className='menu-icon';icon.setAttribute('aria-hidden','true');icon.textContent=meta.icon||(meta.back?'←':'›');
  const copy=document.createElement('span');copy.className='menu-copy';
  const name=document.createElement('span');name.className='menu-title';name.textContent=label;
  const small=document.createElement('small');small.textContent=detail||'';copy.append(name,small);
  const arrow=document.createElement('span');arrow.className='menu-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='›';
  b.append(icon,copy,arrow);b.onclick=()=>{audio('jump');action()};$('modeButtons').append(b)
 });
 $('modal').querySelector('.home-showcase')?.remove();
 if(screen==='home'){
  const showcase=document.createElement('section');showcase.className='home-showcase';showcase.setAttribute('aria-label','Destaques');
  const cards=[['MATHEUS','Lutador em destaque',0],['DENIBOY','Lutador em destaque',4],['TREINO','Arena de prática',-1]];
  for(const [name,caption,id] of cards){
   const card=document.createElement('button');card.type='button';card.className='showcase-card';
   const art=document.createElement('canvas');art.width=400;art.height=250;art.dataset.showcase=String(id);art.setAttribute('aria-hidden','true');
   const label=document.createElement('span');label.className='showcase-label';
   const title=document.createElement('strong');title.textContent=name;const sub=document.createElement('small');sub.textContent=caption;
   label.append(title,sub);card.append(art,label);
   card.onclick=()=>{audio('jump');if(id<0)trainingMenu();else{selectCharacters('cpu');selectedFighters[0]=id;characterSelectPage()}};
   showcase.append(card);
  }
  $('modal').append(showcase);
 }
 $('pause').textContent='Pausar';keys.clear();pressed.clear();decorateModes();
}
const backItem=()=>['Voltar','',openMenu,{icon:'←',back:true}];
let selectedMode='cpu',selectedFighters=[0,1,2,3],selectingPlayer=0;
function openMenu(){menuPage('Escolha seu modo','',[
 ['Jogar','Somente duelos 1v1',playMenu,{featured:true,icon:'VS'}],
 ['Treino','Arena de prática',trainingMenu,{icon:'◎'}],
 ['Online','Em desenvolvimento',onlineMenu,{icon:'↗',pending:true}],
 ['História','Em desenvolvimento',storyMenu,{icon:'▤',pending:true}],
 ['Configurações','Som e controles',settingsMenu,{icon:'⚙'}]
],'','home')}
function playMenu(){menuPage('Jogar','Escolha um duelo 1v1.',[
 ['1v1 · CPU','Você contra o computador',()=>selectCharacters('cpu'),{icon:'1v1'}],
 ['Duelo local','Dois jogadores neste computador',()=>selectCharacters('local'),{icon:'2'}],backItem()
],'','play')}
function trainingMenu(){menuPage('Treino','Pratique os sistemas em duelos 1v1.',[
 ['Laboratório de combate','Combos, esquivas e dados de golpe',()=>selectCharacters('training'),{icon:'◎'}],
 ['1v1 · CPU','Contra o computador',()=>selectCharacters('cpu'),{icon:'1v1'}],
 ['Duelo local','Dois jogadores',()=>selectCharacters('local'),{icon:'2'}],backItem()
],'','training')}
function storyMenu(){menuPage('História','A campanha ainda está em desenvolvimento.',[backItem()],'','story')}
function onlineMenu(){menuPage('Online','O modo online ainda está em desenvolvimento.',[
 ['1v1 · CPU','Testar o combate contra o computador',()=>selectCharacters('cpu'),{icon:'1v1'}],backItem()
],'','online')}
function settingsMenu(){menuPage('Configurações','',[
 ['Som: '+(muted?'desativado':'ativado'),'Efeitos sonoros',()=>{muted=!muted;$('sound').textContent=muted?'🔇':'🔊';settingsMenu()},{icon:'♪'}],
 ['Tela cheia','Também disponível com F',()=>$('full').click(),{icon:'⛶'}],backItem()
],'P1: A/D mover · W/S direção · Espaço pular · Cliques esquerdo/direito atacar · Shift esquerdo dash/esquiva.','settings')}

$('menuSound').onclick=()=>{$('sound').click();$('menuSound').textContent=muted?'Som desligado':'Som ligado'};
$('menuFull').onclick=()=>$('full').click();

const matchNames={cpu:'1V1 · CPU',local:'DUELO LOCAL',training:'LABORATÓRIO'};
const matchCount=()=>2;
let selectionBack=playMenu,matchLoading=false;
const playerName=(i,m)=>i===0?'P1 · VOCÊ':m==='local'?'P2 · LOCAL':m==='training'?'P2 · ALVO':'P'+(i+1)+' · CPU';
const stageColor=(id)=>palette[id].accent;
const weaponName=id=>id===0?'Espadas duplas':id===2?'Lâmina · protótipo':id===4?'Ferrão · lança longa':'Manoplas · protótipo';
const deniBoyArt=new Image();deniBoyArt.decoding='async';deniBoyArt.onload=()=>{if(typeof paintMenuPreviews==='function')paintMenuPreviews();if(typeof refreshMatheusPortrait==='function')refreshMatheusPortrait();if(typeof refreshDeniBoyPortraits==='function')refreshDeniBoyPortraits();};deniBoyArt.src='lutadores/DeniBoy/ea06f7e4-60cb-4fd4-b07f-d2412a6401da.webp';
function refreshDeniBoyPortraits(){
 for(const p of players){if((p.fighterId??p.i)!==4)continue;const pc=$('portrait'+p.i);if(!pc)continue;const c=pc.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,pc.width,pc.height);c.save();c.translate(36,55);c.scale(1.12,1.12);drawFighter(c,{...p,x:0,y:0,facing:1},true);c.restore();}
}
// O Ferrão usa a mesma lógica de antecipação, impacto e recuperação do golpe
// já calculado pelo combate. Esta camada é exclusivamente visual.
function deniBoyWeaponPose(p,portrait=false){
 const a=p.attack,mode=p.animMode||(!p.ground?'jump':'idle');
 let bodyAngle=0,bodyX=0,bodyY=0,weaponAngle=-.08,weaponX=0,weaponY=0;
 if(mode==='idle'){
  const breath=Math.sin(frame*.045+(p.i||0)*.7);
  bodyY=breath*.65;bodyAngle=breath*.012;weaponAngle=-.08+breath*.025;
 }else if(mode==='walk'){
  const stride=p.run||0;bodyY=Math.abs(Math.sin(stride))*.8;bodyAngle=Math.sin(stride)*.025;
  weaponAngle=-.06+Math.sin(stride+.7)*.07;weaponY=Math.sin(stride+.7)*1.0;
 }else if(mode==='run'){
  const stride=p.run||0;bodyX=1.1;bodyY=Math.abs(Math.sin(stride))*.9;
  bodyAngle=-.055+Math.sin(stride)*.035;weaponAngle=-.22+Math.sin(stride+.8)*.10;
  weaponY=-2+Math.sin(stride)*1.2;
 }else if(mode==='jump'){
  const vy=p.vy||0;bodyAngle=vy<0?-.035:.045;bodyY=-1.2;
  weaponAngle=vy<0?-.20:.12;weaponY=vy<0?-2:2;
 }
 let trail=0,stage='guard',progress=0;
 if(a){
  const start=Math.max(1,a.start),active=Math.max(1,a.active),end=Math.max(1,a.end);
  const thrust=a.dir==='neutral';
  const upward=a.dir==='recovery';
  const downward=a.dir==='down'||a.dir==='groundPound';
  const downAngle=a.air?1.12:.46;
  if(a.t<a.start){
   stage='windup';progress=clamp(a.t/start,0,1);
   const pull=progress*progress*(3-2*progress);
   weaponAngle=thrust?-.08:upward?-1.02:downward?downAngle:-.68;
   weaponX=thrust?-17*pull:-7*pull;weaponY=downward?-2:-1;
   bodyAngle=-.055*pull;bodyX=-1.8*pull;
  }else if(a.t<a.start+a.active){
   stage='active';progress=clamp((a.t-a.start)/active,0,1);
   const sweep=1-Math.pow(1-progress,3);
   if(thrust){
    weaponAngle=lerp(-.08,.015,sweep);weaponX=lerp(-15,22,sweep);
    weaponY=lerp(-1,0,sweep);bodyAngle=-.09+sweep*.025;
   }else if(upward){
    weaponAngle=lerp(-1.02,-.82,sweep);weaponX=lerp(-5,9,sweep);
    weaponY=lerp(-5,-12,sweep);bodyAngle=-.12;
   }else if(downward){
    weaponAngle=lerp(downAngle,downAngle+.14,sweep);weaponX=lerp(-5,12,sweep);
    weaponY=lerp(-1,a.air?12:4,sweep);bodyAngle=.07;
   }else{
    const half=sweep<.53?sweep/.53:(sweep-.53)/.47;
    weaponAngle=sweep<.53?lerp(-.68,.52,half):lerp(.52,-.28,half);
    weaponX=lerp(-7,7,sweep);weaponY=lerp(-2,2,sweep);bodyAngle=-.055+sweep*.09;
   }
   bodyX=lerp(-1,3,sweep);trail=1;
  }else{
   stage='recovery';progress=clamp((a.t-a.start-a.active)/end,0,1);
   const settle=1-(progress*progress*(3-2*progress));
   const target=thrust?-.08:upward?-1.02:downward?downAngle:-.08;
   weaponAngle=lerp(target,weaponAngle,settle);
   weaponX*=settle;weaponY*=settle;bodyAngle*=settle;bodyX*=settle;
   trail=.14*(1-progress);
  }
 }
 if(p.stun){bodyAngle+=clamp((p.vx||0)*.012,-.22,.22);weaponAngle+=.12}
 if(p.dodge){bodyAngle+=Math.sin((12-p.dodge)/12*Math.PI)*.12;weaponAngle-=.12}
 return {bodyAngle,bodyX,bodyY,weaponAngle,weaponX,weaponY,trail,stage,progress,heavy:!!(a&&a.kind==='heavy'),air:!!(a&&a.air),portrait};
}
function drawDeniBoySpear(c,pose,pal){
 const length=pose.portrait?78:138,bladeStart=length-29,tail=-35;
 c.save();c.translate(13+pose.weaponX,-23+pose.weaponY);c.rotate(pose.weaponAngle);
 // Rastro acompanha a ponta e a direção real da lança; sem aura circular.
 if(pose.trail>.025){
  c.save();c.globalAlpha=pose.trail*(pose.heavy?.34:.24);
  c.strokeStyle='#dceeff';c.lineWidth=pose.heavy?5:3;c.lineCap='round';
  c.beginPath();c.moveTo(bladeStart-12,-1);c.quadraticCurveTo(length-8,-(pose.heavy?13:8),length+2,-1);c.stroke();
  c.globalAlpha*=.65;c.strokeStyle='#ffffff';c.lineWidth=1.3;
  c.beginPath();c.moveTo(bladeStart-8,1);c.lineTo(length-2,0);c.stroke();c.restore();
 }
 // Haste longa e estreita, com núcleo escuro e reflexo metálico.
 line(c,tail,0,bladeStart+2,0,'#182536',pose.portrait?3.5:5.5);
 line(c,tail+3,-1,bladeStart-2,-1,'#8296ad',pose.portrait?1:1.6);
 line(c,tail+7,1,bladeStart-5,1,'#34475d',1);
 // Empunhadura traseira e duas faixas de aderência.
 round(c,tail-5,-4,13,8,3,'#202b3b','#0b111d',1.5);
 circle(c,tail-5,0,3.4,'#b8d7ff','#202b3b',1.2);
 for(const gx of [2,31]){
  line(c,gx,-3,gx+5,3,'#b7c4d4',2);
  line(c,gx+5,-3,gx+10,3,'#53677f',1.5);
 }
 // Pequena guarda entre a haste e a ponta.
 line(c,bladeStart-2,-7,bladeStart-2,7,'#aebed0',2.5);
 line(c,bladeStart-5,-5,bladeStart+1,5,'#53677f',1);
 // Ponta afiada em formato de folha, maior que a guarda e alinhada à haste.
 path(c,[[bladeStart-3,-4.2],[length-12,-3.2],[length,0],[length-12,3.2],[bladeStart-3,4.2]],'#e5eef8','#71849e',1.4);
 line(c,bladeStart+1,-.8,length-8,-.4,'#ffffff',1.1);
 c.restore();
}
// Folhas de animação fornecidas para DeniBoy.
const deniSheetCache=Object.create(null);
function getDeniSheet(key){
 if(deniSheetCache[key])return deniSheetCache[key];
 const entry=deniSheetCache[key]={frames:null};
 const script=document.createElement('script');
 script.src='lutadores/DeniBoy/sheets/'+key+'.js';
 script.onload=()=>{
  const src=window.deniSheets?.[key];if(!src)return;
  const image=new Image();
  image.onload=()=>{
   // Folhas normalizadas com origem e chão fixos.
   const rows=key==='hit'?1:2,frames=[];
   for(let i=0;i<6*rows;i++){
    const x=i%6*272,y=Math.floor(i/6)*400;
    frames.push({x,y,w:272,h:400,bottom:y+388});
   }
   entry.scale=118/352;entry.image=image;entry.frames=frames;
  };
  image.src=src;
 };
 document.head.append(script);return entry;
}
function updateDeniAnimation(p){
 if((p.fighterId??p.i)!==4)return;
 const old=p.deniState||'idle';
 if(!p.ground)p.deniLanding=0;
 else if(p.deniWasGround===false)p.deniLanding=12;
 else p.deniLanding=Math.max(0,(p.deniLanding||0)-1);
 let next=p.stun?'hit':p.dodge?'dodge':p.dash?'dash':!p.ground?(Math.abs(p.vx||0)>2.5?'jumpMoving':'jump'):
  p.deniLanding?'landing':Math.abs(p.vx||0)>5.1?'run':Math.abs(p.vx||0)>.75?'walk':'idle';
 if(p.attack)next='attack';
 // A fase dos passos acompanha a distância percorrida.
 if(next==='walk'||next==='run'){
  const stride=next==='walk'?105:155;
  p.deniStridePhase=next===old?((p.deniStridePhase||0)+Math.abs(p.vx||0)/stride)%1:0;
 }
 p.deniAge=next===old?(p.deniAge||0)+1:0;
 p.deniState=next;p.deniWasGround=p.ground;
}
function drawDeniSheet(c,p){
 const state=p.deniState||'idle',key=state==='attack'?'idle':state;
 let sheet=getDeniSheet(key);if(!sheet.frames){sheet=getDeniSheet('idle');if(!sheet.frames)return false;}
 const count=sheet.frames.length,age=p.deniAge||0;
 let idx;
 if(key==='walk'||key==='run')idx=Math.floor((p.deniStridePhase||0)*count)%count;
 else if(key==='idle')idx=Math.floor(frame/7)%count;
 else if(key==='jump'||key==='jumpMoving')idx=age<2?3:(p.vy||0)<-7?4:(p.vy||0)<-2?5:(p.vy||0)<3?7:(p.vy||0)<8?8:9;
 else if(key==='dash'||key==='dodge')idx=clamp(Math.floor(age/2),0,count-1);
 else if(key==='landing')idx=clamp(Math.floor(age/2),0,count-1);
 else idx=clamp(Math.floor(age/3),0,count-1);
 const f=sheet.frames[idx]||sheet.frames[0],k=sheet.scale;
 // Compensa a pequena diferença de altura dos pés na folha de caminhada.
 const walkFeet=[389,389,389,389,382,387,389,389,389,389,385,389];
 const foot=key==='walk'?walkFeet[idx]:388;
 c.save();c.drawImage(sheet.image,f.x,f.y,f.w,f.h,-f.w*k/2,30-foot*k,f.w*k,f.h*k);c.restore();return true;
}
function drawDeniBoy(c,p,portrait=false){
 if(!portrait&&drawDeniSheet(c,p)){drawDeniBoySpear(c,deniBoyWeaponPose(p,false),palette[4]);return true;}
 if(!deniBoyArt.complete||!deniBoyArt.naturalWidth)return false;
 const h=portrait?54:68,w=h*(deniBoyArt.naturalWidth/deniBoyArt.naturalHeight);
 const pose=deniBoyWeaponPose(p,portrait),baseY=portrait?-55:-42;
 c.save();
 // Mesma altura visual de Matheus, com os pés apoiados na mesma linha.
 if(portrait){c.scale(64/54,64/54)}
 else{c.translate(0,30);c.scale(118/68,118/68);c.translate(0,-26)}
 c.globalAlpha=p.flash&&frame%4<2?.72:1;
 c.translate(pose.bodyX,pose.bodyY);c.translate(0,-24);c.rotate(pose.bodyAngle);c.translate(0,24);
 c.drawImage(deniBoyArt,-w/2,baseY,w,h);
 if(!portrait)drawDeniBoySpear(c,pose,palette[4]);
 else{
  // Retrato mantém a arma visível sem efeito de ataque.
  const mini={...pose,weaponAngle:-.22,weaponX:0,weaponY:0,trail:0,heavy:false};
  c.save();c.scale(.72,.72);drawDeniBoySpear(c,mini,palette[4]);c.restore();
 }
 c.restore();return true;
}
function previewCanvas(id,portrait=false){const c=document.createElement('canvas');c.width=portrait?88:240;c.height=portrait?80:190;c.dataset.preview=id;c.dataset.portrait=portrait?'1':'0';return c}
function paintPreview(c,id,portrait=false,time=0,index=0){
 const g=c.getContext('2d'),w=c.width,h=c.height;
 g.clearRect(0,0,w,h);g.save();
 if(!portrait){
  g.fillStyle='#0a1826';g.beginPath();g.ellipse(w/2,h-15,w*.33,10,0,0,Math.PI*2);g.fill();
  g.strokeStyle=palette[id].accent;g.lineWidth=2;g.stroke();
  g.fillStyle='#214653';g.beginPath();g.ellipse(w/2,h-19,w*.30,5,0,0,Math.PI*2);g.fill();
 }
 const z=portrait?.9:(id===0||id===4)?1.22:1.65;
 g.translate(w/2,portrait?h*.82:h-19-30*z);g.scale(z,z);
 drawFighter(g,{i:index,fighterId:id,x:0,y:0,facing:1,ground:true,vx:0,health:1000,visualAnim:{mode:'idle',phase:0,time:time,air:0}},portrait);g.restore();
}
function paintHomeShowcase(){
 document.querySelectorAll('[data-showcase]').forEach(c=>{
  const g=c.getContext('2d'),id=Number(c.dataset.showcase);g.clearRect(0,0,c.width,c.height);
  const ids=id<0?[0,4]:[id];
  ids.forEach((fid,i)=>{
   g.save();const z=id<0?1.65:2.15;
   g.translate(id<0?c.width*(i+1)/3:c.width*.5,235-30*z);
   g.scale(z,z);
   drawFighter(g,{i,fighterId:fid,x:0,y:0,facing:i?-1:1,ground:true,vx:0,health:1000,visualAnim:{mode:'idle',phase:0,time:Math.floor(performance.now()/16),air:0}},false);
   g.restore();
  });
 });
}
function paintMenuPreviews(){
 paintHomeShowcase();
 document.querySelectorAll('[data-preview]').forEach(c=>paintPreview(c,Number(c.dataset.preview),c.dataset.portrait==='1',Math.floor(performance.now()/16),Number(c.dataset.slot||0)));
 document.querySelectorAll('[data-mode-art]').forEach(c=>{
  const ids=c.dataset.modeArt.split(',').map(Number),g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);
  g.fillStyle='#173e50';g.fillRect(12,99,c.width-24,7);g.fillStyle='#6bdcc7';g.fillRect(12,98,c.width-24,2);
  ids.forEach((id,i)=>{g.save();let z=id===0?(ids.length>2?.57:.73):(ids.length>2?.68:.92);g.translate(c.width*(i+1)/(ids.length+1),98-30*z);g.scale(z,z);drawFighter(g,{i,fighterId:id,x:0,y:0,facing:i%2?-1:1,ground:true,vx:0,health:1000,visualAnim:{mode:'idle',phase:0,time:0,air:0}},false);g.restore()});
 });
}
function decorateModes(){
 const screens=['play','training','online'];if(!screens.includes($('overlay').dataset.screen))return;
 const options=[...$('modeButtons').querySelectorAll('.menu-card:not(.menu-back)')];
 options.forEach(b=>{
  const n=b.querySelector('.menu-title').textContent.toLowerCase(),ids=n.includes('laboratório')?[0]:[0,1];
  const art=document.createElement('span');art.className='mode-illustration';const c=document.createElement('canvas');c.width=300;c.height=112;c.dataset.modeArt=ids.join(',');art.append(c);
  const badge=document.createElement('b');badge.textContent=n.includes('laboratório')?'TREINO':'1 × 1';art.append(badge);
  b.querySelector('.menu-icon').replaceWith(art);b.classList.add('mode-illustrated');b.classList.remove('featured');
 });paintMenuPreviews();
}
function statsPanel(id){
 const fighter=palette[id]||palette[0],k=fighterKits[fighter.name]||fighterKits.MATHEUS;
 const light=Object.values(k?.ground?.light||{}),heavy=Object.values(k?.ground?.heavy||{});
 const moves=light.length?light:Object.values(fighterKits.MATHEUS.ground.light);
 const strong=heavy.length?heavy:Object.values(fighterKits.MATHEUS.ground.heavy);
 const power=Math.round(Math.max(...strong.map(a=>a.damage))*6),startup=Math.min(...moves.map(a=>a.start));
 const reach=Math.max(...moves.map(a=>a.reach)),recovery=Math.min(...moves.map(a=>a.missEnd));
 return '<div class="stats" title="Dados atuais dos golpes terrestres">'+[['Dano',power,120],['Início (f)',startup,12],['Alcance',reach,130],['Recup. (f)',recovery,25]].map(([n,v,m])=>'<div class="stat"><span>'+n+'</span><i><b style="width:'+Math.min(100,v/m*100)+'%"></b></i><em>'+v+'</em></div>').join('')+'</div>';
}
function fighterStage(i,m,loading=false){
 const id=selectedFighters[i],el=document.createElement(loading?'div':'button');el.className=loading?'match-fighter':'fighter-stage'+(selectingPlayer===i?' active':'');el.style.setProperty('--accent',stageColor(id,i,m));
 if(!loading){el.type='button';el.setAttribute('aria-pressed',String(selectingPlayer===i));el.onclick=()=>{selectingPlayer=i;characterSelectPage()}}
 const teamLabel='';
 el.innerHTML='<span class="stage-id">'+playerName(i,m)+teamLabel+'</span><div class="stage-art"></div><strong class="stage-name">'+palette[id].name+'</strong><small class="stage-weapon">'+weaponName(id)+'</small>'+statsPanel(id);
 const c=previewCanvas(id);c.dataset.slot=i;el.querySelector('.stage-art').append(c);return el;
}
function selectCharacters(m){
 if(matchLoading)return;const screen=$('overlay').dataset.screen;selectionBack=screen==='training'?trainingMenu:screen==='online'?onlineMenu:playMenu;
 selectedMode=m;selectedFighters=[0,1];selectingPlayer=0;characterSelectPage();
}
function characterSelectPage(){
 $('modal').querySelector('.home-showcase')?.remove();
 state='menu';syncLab();$('overlay').dataset.screen='select';$('overlay').hidden=false;menuBackAction=selectionBack;
 $('modalTitle').textContent='Escolha os lutadores';$('modalSub').hidden=false;$('modalSub').textContent='Clique no participante e depois no retrato do lutador.';
 $('modalHint').hidden=true;$('modeButtons').innerHTML='';
 const wrap=document.createElement('div');wrap.className='fighter-select';const count=matchCount(selectedMode);
 const rules=document.createElement('div');rules.className='select-rules';rules.innerHTML='<strong>'+matchNames[selectedMode]+'</strong><span>Estação Nimbus</span><span>'+(selectedMode==='training'?'Prática livre':'Rounds configuráveis')+'</span><span>'+count+' participantes</span>';if(selectedMode!=='training'){const ruleLabel=document.createElement('label');ruleLabel.className='round-choice';ruleLabel.textContent='Formato';const ruleSelect=document.createElement('select');ruleSelect.innerHTML='<option value="best1">Melhor de 1</option><option value="best3">Melhor de 3</option><option value="best5">Melhor de 5</option>';ruleSelect.value=roundFormat;ruleSelect.onchange=()=>{roundFormat=ruleSelect.value;updateMatchInfo()};ruleLabel.append(ruleSelect);rules.append(ruleLabel)}wrap.append(rules);
 const grid=document.createElement('div');grid.className='fighter-grid';
 palette.forEach((p,id)=>{const b=document.createElement('button');b.type='button';b.className='fighter-option'+(selectedFighters[selectingPlayer]===id?' chosen':'');b.style.setProperty('--accent',p.accent);b.setAttribute('aria-label',p.name);b.setAttribute('aria-pressed',String(selectedFighters[selectingPlayer]===id));b.append(previewCanvas(id,true));const label=document.createElement('strong');label.textContent=p.name;b.append(label);const marks=document.createElement('span');marks.className='pick-marks';selectedFighters.slice(0,count).forEach((pick,i)=>{if(pick===id){const mark=document.createElement('i');mark.textContent='P'+(i+1);marks.append(mark)}});b.append(marks);b.onclick=()=>{selectedFighters[selectingPlayer]=id;characterSelectPage()};grid.append(b)});wrap.append(grid);
 const stages=document.createElement('div');stages.className='fighter-platforms';stages.style.setProperty('--count',count);for(let i=0;i<count;i++)stages.append(fighterStage(i,selectedMode));wrap.append(stages);
 const actions=document.createElement('div');actions.className='select-actions';const back=document.createElement('button');back.type='button';back.textContent='← Voltar';back.onclick=selectionBack;const start=document.createElement('button');start.type='button';start.className='confirm';start.textContent='INICIAR PARTIDA →';start.onclick=startSelectedMatch;actions.append(back,start);wrap.append(actions);$('modeButtons').append(wrap);paintMenuPreviews();
}
const matchTips=['Combine W, S ou uma direção lateral com os ataques para variar seus golpes.','Use Espaço para pular e Shift para esquivar ou dar dash.','Cada lutador tem alcance, velocidade e recuperação próprios.','Ataques fortes causam mais dano, mas deixam aberturas para o adversário.'];
function startSelectedMatch(){
 if(matchLoading)return;matchLoading=true;menuBackAction=null;keys.clear();pressed.clear();
 const m=selectedMode,count=matchCount(m),load=$('loading');load.classList.add('match-loading');load.innerHTML='<div class="match-heading"><small>PREPARANDO A PARTIDA</small><strong>'+matchNames[m]+' · ESTAÇÃO NIMBUS</strong></div><div class="match-lineup"></div><div class="loading-track"><i></i></div><p class="match-tip">'+matchTips[Math.floor(Math.random()*matchTips.length)]+'</p>';
 const lineup=load.querySelector('.match-lineup');lineup.style.setProperty('--count',count);for(let i=0;i<count;i++)lineup.append(fighterStage(i,m,true));load.hidden=false;paintMenuPreviews();
 setTimeout(()=>{load.hidden=true;load.innerHTML='';matchLoading=false;reset(m)},1650);
}

function pause(){if(state==='playing'){state='paused';$('pause').textContent='Continuar';showToast('PAUSADO',999999);keys.clear();pressed.clear()}else if(state==='paused'){state='playing';$('pause').textContent='Pausar';toastTime=0;$('toast').classList.remove('show');canvas.focus()}}
function audio(type){if(muted)return;try{ac??=new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume();let o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;let f=type==='hit'?125:type==='ko'?440:type==='jump'?320:180;o.type=type==='hit'?'triangle':type==='ko'?'sawtooth':'sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(type==='ko'?80:f*(type==='jump'?1.8:.5),t+.14);g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.001,t+.19);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.2)}catch(e){}}
function burst(x,y,color,n=12,vel=5){for(let i=0;i<n;i++){let a=rand(0,Math.PI*2),s=rand(1,vel);particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rand(12,34),max:34,size:rand(2,5),color})}}
function input(p){if(matchPhase==='finisher'&&p===finishLoser)return {x:0,up:false,down:false,jump:false,light:false,heavy:false,dodge:false};if(matchPhase==='finisher'&&p===finishWinner){if(p.i!==0&&mode!=='local')return {x:Math.sign(finishLoser.x-p.x),up:false,down:false,jump:false,light:false,heavy:false,dodge:false};const k=bindings[p.i];return {x:Number(keys.has(k[1]))-Number(keys.has(k[0])),up:false,down:false,jump:false,light:false,heavy:false,dodge:false}}if(p.i!==0&&!(p.i===1&&mode==='local'))return bot(p);let k=bindings[p.i];return {x:Number(keys.has(k[1]))-Number(keys.has(k[0])),up:keys.has(k[2]),down:keys.has(k[3]),jump:pressed.has(k[7]),light:pressed.has(k[4]),heavy:pressed.has(k[5]),dodge:pressed.has(k[6]),dodgeHeld:keys.has(k[6])}}
function bot(p){let q=players.filter(q=>enemies(p,q)&&!q.out&&!q.respawn).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0],o={x:0,up:false,down:false,jump:false,light:false,heavy:false,dodge:false};if(mode==='training'){
 if(!q||lab.bot==='still')return o;
 if(p.stun>0||p.holdDodgeArmed){
  o.dodgeHeld=true;
  if(p.botDodgeSerial!==p.lastHitSerial){o.dodge=true;p.botDodgeSerial=p.lastHitSerial;}
  if(!p.ground&&lab.bot==='away')o.x=Math.sign(p.x-q.x)||1;
  if(!p.ground&&lab.bot==='up')o.up=true;
 }
 return o;
 }if(!q)return o;let dx=q.x-p.x,dy=q.y-p.y,abs=Math.abs(dx);if(p.aiWait>0)p.aiWait--;if(p.aiAttack>0)p.aiAttack--;let off=p.x<320||p.x>960;if(!p.ground&&off){o.x=Math.sign(640-p.x);if((p.wall||p.vy>1&&p.jumps)&&p.aiWait===0){o.jump=true;p.aiWait=15}if(p.y>530&&p.dodgeCD===0){o.dodge=true;o.up=true}return o}
o.x=abs>65?Math.sign(dx):0;if(p.aiWait===0&&dy<-65&&p.jumps>0){o.jump=true;p.aiWait=25}if(dy>100&&p.ground&&p.platform&&!p.platform.main)o.down=true;if(abs<115&&Math.abs(dy)<50&&p.ground&&p.aiAttack===0&&!p.attack){o.light=Math.random()<.65;o.heavy=!o.light;p.aiAttack=15+Math.random()*20;o.x=Math.sign(dx);if(Math.random()<.18)o.down=true;else if(Math.random()<.2){o.up=true;o.x=0}}if(q.attack&&abs<95&&Math.abs(dy)<55&&p.dodgeCD===0&&Math.random()<.05){o.dodge=true;o.x=p.ground?0:-Math.sign(dx)}else if(p.ground&&abs>190&&!p.dashCD&&Math.random()<.016)o.dodge=true;return o}
// V0.19 — dados por LUTADOR (não por arma e não por paridade do índice).
// dano, preparação, ativo, recuperação acerto/erro, largura/altura,
// lançamento X/Y, atordoamento e bloqueio pós-acerto/erro.
function combatMove(damage,start,active,hitEnd,missEnd,reach,height,kx,ky,stun,hitLock,missLock){
  return {damage,start,active,hitEnd,missEnd,reach,height,kx,ky,stun,hitLock,missLock};
}
// V0.21: recuperação geral e recarga do próprio golpe são independentes.
// Após um acerto, outros golpes ficam disponíveis no fim da recuperação,
// mas repetir o golpe anterior exige tempo suficiente para o adversário reagir.
// Os valores são próprios do GeekFight, não uma tabela de combos predefinidos.
const fighterKits={
 MATHEUS:{
  ground:{
   light:{
    neutral:combatMove(6,6,4,5,13,84,74,1.7,-4.9,20,14,16),
    side:combatMove(8,7,4,5,15,88,44,2.7,-1.8,20,13,17),
    down:combatMove(8,6,4,6,14,88,52,1.3,-6.6,24,16,18)
   },
   heavy:{
    neutral:combatMove(14,11,5,12,20,94,110,4.7,-12,25,12,15),
    side:combatMove(14,13,5,13,23,130,59,10,-5,23,13,17),
    down:combatMove(14,14,6,14,24,124,45,8,-7,24,14,18)
   }
  },
  air:{
   light:{
    neutral:combatMove(7,7,4,6,13,82,58,1.7,-5.2,20,14,16),
    side:combatMove(7,8,4,6,15,94,44,4.5,-2.4,19,13,17),
    down:combatMove(8,7,4,6,15,88,48,2.4,3.6,21,15,18)
   },
   heavy:{
    recovery:combatMove(13,9,5,12,19,98,72,4.5,-10,23,13,16),
    groundPound:combatMove(13,12,6,13,22,104,56,5,8,25,14,17)
   }
  }
 }
};
// Kits próprios para cada lutador. A estrutura dos comandos é compartilhada,
// mas dano, velocidade, alcance, recuperação e força dos golpes são individuais.
function fighterKit(style){
 const ground={light:{neutral:[6,5,5,11,67,70,4,-7],side:[8,6,6,13,99,43,7,-3],down:[8,7,6,14,83,35,4.8,-4]},heavy:{neutral:[14,15,7,21,82,110,6,-12],side:[14,16,7,23,122,59,10,-5],down:[14,18,9,25,116,45,8,-7]}};
 const air={light:{neutral:[7,4,5,12,74,54,3,-8],side:[7,5,5,12,86,42,6,-3],down:[8,6,5,13,80,48,3,4]},heavy:{recovery:[13,10,6,19,90,72,5,-12],groundPound:[13,12,7,22,96,56,5,8]}};
 const kit={ground:{light:{},heavy:{}},air:{light:{},heavy:{}}};
 for(const [zone,table] of Object.entries({ground,air}))for(const [kind,moves] of Object.entries(table))for(const [dir,vals] of Object.entries(moves)){
  let [d,st,act,end,r,h,x,y]=vals;
  const heavy=kind==='heavy';
  d=Math.max(1,Math.round(d*style.damage));
  st+=heavy?style.heavyStartup:style.lightStartup;
  if(zone==='air')st+=style.airStartup;
  end+=style.recovery+(heavy?style.heavyRecovery:0);
  r+=heavy?style.heavyReach:style.lightReach;
  x*=style.force;y+=style.vertical;
  kit[zone][kind][dir]=combatMove(d,st,act,Math.max(4,end-5),end+3,r,h,x,y,Math.round((heavy?24:18)*style.stun),heavy?14:10,heavy?20:15);
 }
 return kit;
}
// Trem-Bala: rushdown, golpes rápidos e aproximação constante.
fighterKits['TREM-BALA']=fighterKit({damage:.94,lightStartup:-1,heavyStartup:1,airStartup:0,recovery:-2,heavyRecovery:1,lightReach:-4,heavyReach:-8,force:.94,vertical:-.4,stun:.96});
// Faísca II: controle de espaço, maior alcance e golpes um pouco mais técnicos.
fighterKits['FAÍSCA II']=fighterKit({damage:.96,lightStartup:1,heavyStartup:0,airStartup:1,recovery:0,heavyRecovery:0,lightReach:13,heavyReach:16,force:.92,vertical:-1.2,stun:1.02});
// Trem-Bala II: brigador pesado, mais dano e impacto, mas deixa aberturas maiores.
fighterKits['TREM-BALA II']=fighterKit({damage:1.08,lightStartup:1,heavyStartup:3,airStartup:1,recovery:2,heavyRecovery:2,lightReach:-9,heavyReach:-5,force:1.12,vertical:.5,stun:1.08});
// DeniBoy: especialista em alcance, estocadas e controle de espaço com o Ferrão longo.
fighterKits['DENIBOY']={
 ground:{
  light:{
   neutral:combatMove(6,6,5,4,15,142,24,2.7,-4.2,19,12,17),
   side:combatMove(5,7,6,3,18,148,48,4.4,-2.8,30,13,18),
   down:combatMove(5,8,6,3,17,112,38,2.6,-5.8,32,14,18)
  },
  heavy:{
   neutral:combatMove(11,13,5,13,23,160,30,5.8,-8.2,25,12,17),
   side:combatMove(10,14,7,15,26,150,60,8.2,-4.2,25,13,18),
   down:combatMove(12,15,7,16,28,125,52,6.5,-9.0,27,14,19)
  }
 },
 air:{
  light:{
   neutral:combatMove(6,7,5,8,16,130,48,3.4,-5.0,20,13,17),
   side:combatMove(7,8,5,9,17,144,42,5.8,-3.0,21,13,18),
   down:combatMove(7,8,6,9,18,112,50,3.4,4.8,21,14,18)
  },
  heavy:{
   recovery:combatMove(10,11,6,12,22,132,58,5.0,-9.5,24,14,18),
   groundPound:combatMove(11,13,7,15,25,132,58,6.0,8.5,26,15,19)
  }
 }
};
function attackData(p,kind,inp,forceGround=false){
 const air=!p.ground&&!forceGround;
 const inputDir=inp.down?'down':inp.up?'neutral':inp.x?'side':'neutral';
 const dir=air&&kind==='heavy'?(inputDir==='down'?'groundPound':'recovery'):inputDir;
 const zone=air?'air':'ground',kit=fighterKits[fighterPalette(p).name]||fighterKits.MATHEUS;
 const data=kit[zone][kind][dir];
 return {...data,key:zone+':'+kind+':'+dir,type:kind,kind,dir,end:data.missEnd,t:0,hit:false,air,gravityCancel:forceGround,hitIds:new Set()};
}
function startAttack(p,kind,inp,forceGround=false){
 if(p.stun||p.attack||p.cooldown||p.dodge||p.respawn)return false;
 const attack=attackData(p,kind,inp,forceGround);
 if((p.moveLocks[attack.key]||0)>0)return false;
 if(attack.dir==='recovery'&&(p.airActions??3)<=0)return false;
 if(inp.x&&!inp.up&&!inp.down&&!forceGround)p.facing=inp.x;
 p.dash=0;p.dashWindow=0;p.sprint=false;p.attack=attack;p.chaseWindow=0;
 if((p.fighterId??p.i)===0&&!attack.air&&kind==='light'){
  // Passos curtos ligados ao golpe, sem prender o corpo nem buscar o alvo.
  const forward=Math.max(0,p.vx*p.facing);
  if(attack.dir==='side')p.vx=p.facing*clamp(3.8+forward*.24,3.8,5.5);
  else if(attack.dir==='down')p.vx=p.facing*clamp(1.9+forward*.4,1.9,3.8);
  else p.vx*=.70;
 }else if(attack.dir==='side')p.vx+=p.facing*(kind==='heavy'?4:2.5);
 if(attack.dir==='recovery'){
  p.airActions=Math.max(0,(p.airActions??3)-1);
  const exhausted=p.recoveryUsed;
  p.vy=exhausted?-5.5:-11.5;p.vx*=.78;p.recoveryUsed=true;attack.damage+=exhausted?2:0;
  attack.ky=-10;
 }
 if(attack.dir==='groundPound'){p.vx*=.45;p.vy=13;attack.ky=12}
 audio('swing');return true;
}
function lockAttack(p,a){
 if(!a)return;
 // Não é um bloqueio global: somente a mesma ação (chão/ar + direção + força).
 const lock=a.hit?a.hitLock:a.missLock;
 p.moveLocks[a.key]=Math.max(p.moveLocks[a.key]||0,lock);
}
function finishAttack(p){
 const a=p.attack;if(!a)return;
 lockAttack(p,a);
 if(a.hit)p.chaseWindow=12;
 p.attack=null;
}

function hitbox(p){
 let a=p.attack;if(!a)return null;
 if((p.fighterId??p.i)===4){
  const reach=a.reach;
  let x=p.x+p.facing*(reach*.57+12),y=p.y-27,w=reach*.86,h=26;
  if(a.dir==='side'){x=p.x+p.facing*(reach*.47+10);y=p.y-27;w=reach*.84;h=a.air?48:54}
  else if(a.dir==='down'||a.dir==='groundPound'){x=p.x+p.facing*(a.air?28:38);y=p.y+(a.air?25:3);w=reach*.66;h=48}
  else if(a.dir==='recovery'){x=p.x+p.facing*10;y=p.y-50;w=reach*.76;h=82}
  else if(a.air){y=p.y-39;h=48}
  return {x,y,w,h};
 }
 let x=p.x+p.facing*((p.fighterId??p.i)===0&&a.kind==='light'&&!a.air&&a.dir==='side'?a.reach*.32+7:a.reach*.46+6),y=p.y-4;
 if(a.dir==='neutral'){x=p.x+p.facing*(a.air?17:(p.fighterId??p.i)===0?19:13);y=p.y-(a.air?43:34)}
 else if(a.dir==='down'||a.dir==='groundPound'){x=p.x+p.facing*(a.air?19:(p.fighterId??p.i)===0&&a.kind==='light'?25:15);y=p.y+(a.air?24:(p.fighterId??p.i)===0&&a.kind==='light'?-4:15)}
 else if(a.dir==='recovery'){x=p.x+p.facing*5;y=p.y-48}
 else if(a.air)y=p.y-7;
 return {x,y,w:a.reach,h:a.height};
}
function hits(p,q){let a=p.attack;if(!a||a.hitIds.has(q.i)||!enemies(p,q)||a.t<a.start||a.t>=a.start+a.active||q.inv||q.dodge||q.respawn||q.out)return false;let b=hitbox(p);return Math.abs(q.x-b.x)<b.w/2+22&&Math.abs(q.y-b.y)<b.h/2+30}
// A contagem é por alvo, com ações livres efetivamente disponíveis antes do próximo impacto.
function countComboWindows(){
 for(const q of players){
  if(q.respawn||q.out){q.chain=null;continue}
  if(q.stun<=1)q.lockedHits=0;
  const c=q.chain;if(!c)continue;
  if(gameTime-c.last>75){q.chain=null;continue}
  if(q.stun<=1){
   c.freeFrames++;
   if(q.dodgeCD<=1&&!q.wall&&!q.dodge&&!q.attack)c.dodgeFrames++;
  }
 }
}
function strike(p,q){
 if(matchPhase!=='fight')return;
 const a=p.attack;a.hitIds.add(q.i);a.hit=true;a.end=a.hitEnd;
 const prev=q.chain,linked=prev&&prev.source===p.i&&gameTime-prev.last<=75;
 const gap=linked?prev.freeFrames:0,dodgeGap=linked?prev.dodgeFrames:0;
 const isTrue=!!linked&&gap===0,repeat=isTrue?(prev.moves[a.key]||0):0;
 const moves=isTrue?{...prev.moves}:{};moves[a.key]=(moves[a.key]||0)+1;
 const streak=isTrue?prev.trueHits+1:1,combo=linked?prev.hits+1:1;
 const punish=gameTime-q.lastDodgeAt<=38&&q.dodgeCD>0&&(!linked||gap>0);
 // Escala de vida 1000 e dano inspirado no SF6; combos perdem dano progressivamente.
 const comboScale=combo===1?1:combo===2?((prev.starterKind||a.kind)==='light'?.9:1):Math.max(.1,1-(combo-2)*.1);
 const dealtDamage=Math.max(1,Math.round(a.damage*6*comboScale*(p.awakened?1.10:1)));
  q.health-=dealtDamage;
 const power=p.awakened?1.10:1;
 // A proteção não concede invulnerabilidade automática no N-ésimo golpe.
 // O tempo de stun diminui progressivamente enquanto o alvo não recupera ação,
 // Repetição aumenta a influência direcional e a dispersão.
 const heldEscape=q.stun>0&&q.holdDodgeArmed;
 q.lockedHits=(q.stun>0?q.lockedHits:0)+1;
 const longChain=Math.max(0,q.lockedHits-3),repeatPenalty=Math.min(5,repeat)*3;
 const decay=longChain*3+repeatPenalty;
 const escapeForce=1+longChain*.15+Math.min(5,repeat)*.18;
 const stun=Math.round(clamp(a.stun-decay,4,40));
 const di=repeat?1.5+Math.min(5,repeat)*.65:.35;
 q.vx=a.kx*p.facing*power*escapeForce+(q.diX||0)*di;
 q.vy=a.ky*power*escapeForce+(q.diY||0)*di*.84;
 // No primeiro contato lateral, a recuperação preserva o passo do atacante.
 // Não altera posição nem velocidade do oponente além do lançamento do golpe.
 if((p.fighterId??p.i)===0&&a.kind==='light'&&!a.air&&a.dir==='side'&&p.ground){
  p.vx=p.facing*clamp(Math.max(0,p.vx*p.facing),2.4,4.2);
 }
 lockAttack(q,q.attack);q.stun=stun;q.ground=false;q.platform=null;q.flash=10;q.attack=null;q.attackBuffer=null;
 q.dodge=0;q.dash=0;q.dashWindow=0;q.dashJump=0;q.sprint=false;q.wall=0;q.wallLock=0;
 q.gcWindow=0;q.chaseWindow=0;q.chaseDodge=false;q.holdDodgeArmed=heldEscape;q.dodgeBuffer=heldEscape?7:0;q.jumpBuffer=0;
 q.jumps=Math.max(q.jumps,1);q.lastHitSerial++;
 q.chain={source:p.i,last:gameTime,hits:combo,trueHits:streak,starterKind:linked?prev.starterKind:a.kind,freeFrames:0,dodgeFrames:0,moves,totalDamage:(linked?prev.totalDamage:0)+dealtDamage};
 p.combo=combo;p.comboT=75;
 if(matchPhase==='fight'&&roundNumber===roundsInMatch()&&!q.awakened&&q.health<=400&&q.health>0)triggerAwakening(q,p);
 const tag=punish?'PUNIÇÃO DE ESQUIVA':isTrue?'TRUE COMBO ×'+streak:linked?'STRING ×'+combo:'';
 if(tag)floaters.push({x:q.x,y:q.y-78,text:tag,life:48,color:isTrue?'#86f4fa':fighterPalette(p).accent});
 if(mode==='training'&&p.i===0){
  lab.lastHit={move:moveLabel(a),damage:dealtDamage,total:q.chain.totalDamage,stun,force:Math.round(Math.hypot(q.vx,q.vy)*10)/10,combo,streak,gap,dodgeGap,kind:tag||'ACERTO',start:a.start,active:a.active,hitEnd:a.hitEnd,missEnd:a.missEnd,hitLock:a.hitLock,missLock:a.missLock};
 }
 burst(q.x,q.y,fighterPalette(p).accent,19,9);burst(q.x,q.y,'#fff2d0',7,11);
 rings.push({x:q.x,y:q.y,r:9,life:15,color:fighterPalette(p).accent});hitStop=Math.max(hitStop,(p.fighterId??p.i)===0?(a.kind==='light'?1:3):(a.kind==='light'?3:6));shake=Math.max(shake,(p.fighterId??p.i)===0?(a.kind==='light'?2.5:7):(a.kind==='light'?5:10));audio('hit');if(q.health<=0)knockOut(q);updateHUD();
}
function knockOut(p){if(p.respawn||p.out)return;let color=fighterPalette(p).accent,x=clamp(p.x,STAGE_LEFT,STAGE_RIGHT),y=clamp(p.y,70,H-35);burst(x,y,color,46,15);rings.push({x,y,r:30,life:28,color});shake=15;audio('ko');p.active=false;p.attack=null;p.attackBuffer=null;p.chain=null;p.health=0;p.vx=p.vy=0;p.stun=0;const opponent=players.find(q=>q!==p);if(mode==='training'){p.respawn=100;showToast('K.O.!',55);updateHUD();return}if(matchPhase!=='fight')return;const needed=roundFormat==='best1'?1:roundFormat==='best3'?2:3;roundWins[opponent.i]++;opponent.roundsWon=roundWins[opponent.i];p.out=true;showToast('ROUND '+roundNumber+' · '+fighterPalette(opponent).name,75);if(roundWins[opponent.i]>=needed){matchPhase='finisher';finishWinner=opponent;finishLoser=p;finishTimer=600;p.out=false;p.finisherDazed=true;p.vx=p.vy=0;p.x=clamp(p.x,STAGE_LEFT,STAGE_RIGHT);p.y=540;opponent.out=false;opponent.finisherDazed=false;opponent.attack=null;opponent.vx=opponent.vy=0;showToast('FINALIZE O OPONENTE!',90)}else{matchPhase='roundEnd';finishTimer=100}updateHUD()}
function respawn(p){p.x=spawnX(p.i);p.y=540;p.vx=p.vy=0;p.health=1000*(1-(mode==='training'&&p.i===1?lab.damage:0)/100);p.jumps=2;p.airActions=3;p.recovery=true;p.recoveryUsed=false;p.gcWindow=0;p.chaseWindow=0;p.chaseDodge=false;p.stun=0;p.attack=null;p.cooldown=0;p.attackBuffer=null;p.moveLocks=Object.create(null);p.chain=null;p.lockedHits=0;p.holdDodgeArmed=false;p.lastDodgeAt=-999;p.botDodgeSerial=-1;p.dodge=0;p.dodgeCD=0;p.inv=120;p.ground=false;p.active=true;p.drop=0;p.trail=[];Object.assign(p,{dash:0,dashCD:0,dashWindow:0,dashDir:0,dashJump:0,sprint:false,wall:0,wallGrip:0,wallUsed:0,wallLock:0,wallContact:0,fastFall:false,jumpBuffer:0,dodgeBuffer:0,downFrames:0});updateHUD()}
function move(p,inp){
 if(matchPhase==='finisher'&&p.finisherDazed){p.vx=p.vy=0;return}if(matchPhase==='roundEnd'||matchPhase==='awakening'){p.vx*=.8;p.vy=0;return}
 if(p.respawn){p.respawn--;if(!p.respawn&&!p.out)respawn(p);return}if(p.out)return;
 const m=movement;let wasGround=p.ground,wasWall=p.wall,oldFacing=p.facing,wasStunned=p.stun>0;p.diX=inp.x;p.diY=inp.up?-1:inp.down?1:0;
 ['stun','cooldown','dodgeCD','inv','drop','flash','comboT','dashCD','dashWindow','dashJump','wallLock','jumpBuffer','dodgeBuffer','gcWindow','chaseWindow'].forEach(k=>p[k]=Math.max(0,p[k]-1));
 for(const k of Object.keys(p.moveLocks)){if(--p.moveLocks[k]<=0)delete p.moveLocks[k]}
 if(p.attackBuffer&&--p.attackBuffer.ttl<=0)p.attackBuffer=null;
 if(!wasStunned&&(inp.light||inp.heavy))p.attackBuffer={kind:inp.heavy?'heavy':'light',input:{x:inp.x,up:inp.up,down:inp.down},ttl:(p.fighterId??p.i)===0?10:6};
 if(inp.jump)p.jumpBuffer=6;
 if(inp.dodge){p.dodgeBuffer=7;if(wasStunned&&inp.dodgeHeld)p.holdDodgeArmed=true;}
 if(!inp.dodgeHeld)p.holdDodgeArmed=false;
 if(p.holdDodgeArmed)p.dodgeBuffer=7;
 if(p.attack){
  const a=p.attack;a.t++;
  // Pulo, dash e outro ataque entram no primeiro quadro após a recuperação.
  // Não se pode cancelar antecipadamente a recarga repetindo o próprio golpe.
  if(a.t>=a.start+a.active+a.end)finishAttack(p);
 }
 // Inputs guardados brevemente podem sair no primeiro quadro legal.
 if(!p.stun&&p.attackBuffer&&!p.attack&&(p.gcWindow>0||p.dodge&&p.chaseDodge)){
  const b=p.attackBuffer,oldDodge=p.dodge,gravity=p.gcWindow>0;
  p.dodge=0;
  if(startAttack(p,b.kind,b.input,gravity)){p.gcWindow=0;p.chaseDodge=false;p.attackBuffer=null;if(!gravity)p.inv=Math.min(p.inv,p.attack.start)}
  else p.dodge=oldDodge;
 }
 if(!p.stun&&!p.dodge){
  // Dash and dodge use the same button, but the ground dash never grants invulnerability.
  if(p.dodgeBuffer&&!p.attack){
   if(p.chaseWindow>0&&(inp.x||inp.up||inp.down)){let dx=inp.x,dy=inp.up?-1:inp.down?1:0;if(dx*p.facing<0&&dy===0)dx=0;let mag=Math.hypot(dx,dy)||1;p.dodge=17;p.inv=Math.max(p.inv,10);p.vx=dx/mag*17;p.vy=dy/mag*17;p.chaseDodge=true;p.chaseWindow=0;p.dodgeBuffer=0;p.holdDodgeArmed=false;}
   else if(p.ground&&inp.x&&!p.dashCD&&!p.holdDodgeArmed){p.dash=m.dashFrames;p.dashCD=m.dashCooldown;p.dashDir=inp.x;p.dashWindow=m.dashJumpWindow;p.sprint=true;p.vx=inp.x*(inp.x===oldFacing?m.dashSpeed:m.backdashSpeed);p.dodgeBuffer=0;p.holdDodgeArmed=false;burst(p.x,p.y+24,'#ddedff9a',10,4)}
   else if(!p.wall&&p.dodgeCD===0&&(!p.ground||!inp.x||p.holdDodgeArmed)){let dx=p.ground?0:inp.x,dy=p.ground?0:inp.up?-1:inp.down?1:0;let mag=Math.hypot(dx,dy);p.dodge=wasGround?m.groundDodge:mag?m.airDodge:m.spotAir;if(!wasGround&&!mag)p.gcWindow=18;p.dodgeCD=wasGround?m.groundDodgeCD:m.airDodgeCD;p.inv=Math.max(p.inv,p.dodge+1);p.dash=0;p.dashWindow=0;p.sprint=false;p.vx=mag?dx/mag*14:0;p.vy=mag?dy/mag*14:0;p.dodgeBuffer=0;p.holdDodgeArmed=false;p.lastDodgeAt=gameTime;burst(p.x,p.y,fighterPalette(p).accent,11,4)}
  }
  if(!p.dodge){
   if(inp.x&&!p.attack&&!p.dash&&!p.wallLock)p.facing=inp.x;
   if(p.jumpBuffer&&!p.attack){
    if(p.ground){let dj=p.dashWindow>0&&p.dashDir!==0;p.vy=dj?m.dashJump:m.jump;if(dj){p.vx=p.dashDir*m.dashJumpSpeed;p.dashJump=18}p.dash=0;p.dashWindow=0;p.jumps=2;p.airActions=3;p.ground=false;p.platform=null;p.jumpBuffer=0;p.fastFall=false;burst(p.x,p.y+29,'#d4ebff82',8,3);audio('jump')}
    else if(p.wall&&p.wallUsed<m.wallJumpLimit){p.vy=m.wallJump;p.vx=p.wall*m.wallPush;p.wallUsed++;p.wallLock=8;p.wall=0;p.wallContact=0;p.jumps=2;p.airActions=3;p.jumpBuffer=0;burst(p.x,p.y,'#d4ebff82',8,4);audio('jump')}
    else if(p.jumps>0&&p.airActions>0){p.vy=m.airJump;p.jumps--;p.airActions--;p.jumpBuffer=0;p.dashJump=0;p.fastFall=false;burst(p.x,p.y+29,'#d4ebff82',7,3);audio('jump')}
   }
   p.downFrames=inp.down&&!inp.light&&!inp.heavy&&!p.attack?(p.downFrames||0)+1:0;
   if(p.downFrames>9&&p.ground&&p.platform&&!p.platform.main){p.drop=17;p.y+=8;p.ground=false;p.platform=null;p.vy=4}
   if(p.attackBuffer){const b=p.attackBuffer;if(startAttack(p,b.kind,b.input))p.attackBuffer=null}
  }
 }
 let oldX=p.x,oldY=p.y;
 if(p.dodge){p.dodge--;p.vx*=.945;p.vy*=.945;if(!p.dodge)p.chaseDodge=false}
 else{
  if(p.stun){p.vx*=.986;p.dash=0;p.sprint=false}
  else if(p.attack){
   const a=p.attack;
   if((p.fighterId??p.i)===0&&a.kind==='light'){
    if(p.ground){
     if(a.dir==='side'||a.dir==='down'){
      p.vx*=a.hit?.94:.90;
      if(a.t>=a.start+a.active&&inp.x===p.facing)p.vx=clamp(p.vx+inp.x*.40,-5.5,5.5);
     }else p.vx*=.78;
    }else{p.vx*=.975;p.vx=clamp(p.vx+inp.x*.28,-movement.air,movement.air);}
   }else{p.vx*=p.ground?.84:.97;if(!p.ground)p.vx+=inp.x*.20}
  }
  else if(p.dash){p.dash--;p.vx*=.965}
  else if(p.wallLock){p.vx*=.985}
  else if(inp.x){if(!p.ground&&p.dashJump&&Math.sign(p.vx)===inp.x)p.vx=lerp(p.vx,inp.x*m.air,.045);else{let max=p.ground?(p.sprint?m.run*1.22:((p.fighterId??p.i)===4?4.3:m.run)):m.air,acc=p.ground?m.groundAccel:m.airAccel;p.vx=clamp(p.vx+inp.x*acc,-max,max)}if(Math.sign(p.vx)!==inp.x)p.sprint=false}
  else{p.vx*=p.ground?m.groundBrake:m.airBrake;p.sprint=false}
  p.fastFall=!!(inp.down&&!p.ground&&!p.stun&&!p.wall&&(p.vy>=0||p.dashJump>0));
  p.vy+=p.fastFall?m.fastGravity:m.gravity;if(!p.stun)p.vy=Math.min(p.vy,p.fastFall?m.fastFall:m.fall)
 }
 p.x+=p.vx;p.y+=p.vy;p.ground=false;p.platform=null;p.wall=0;
 // One-way platforms: only land when crossing their top from above.
 if(p.vy>=0&&!p.drop){for(const plat of platforms){const overX=p.x+17>plat.x&&p.x-17<plat.x+plat.w;const crossed=plat.main?p.y+30>=plat.y:(oldY+30<=plat.y+4&&p.y+30>=plat.y);if(crossed&&overX){if(p.vy>5)burst(p.x,plat.y,'#c0cade88',5,2.5);p.y=plat.y-30;p.vy=0;p.ground=true;p.platform=plat;p.jumps=2;p.airActions=3;p.recovery=true;p.recoveryUsed=false;p.wallGrip=0;p.wallUsed=0;p.wallContact=0;p.fastFall=false;p.dashJump=0;p.cooldown=0;if(!wasGround&&p.dodgeCD>60)p.dodgeCD=60;break}}}
 // Solid vertical edges below the main platform, with recovery budget to prevent unlimited wall camping.
 if(!p.ground&&!p.wallLock){
  for(const wall of wallEdges){let limit=wall.x+wall.side*19,oldOutside=(oldX-limit)*wall.side>=-4,newOutside=(p.x-limit)*wall.side;let vertical=p.y+24>wall.top+5&&p.y-20<wall.bottom;
   if(oldOutside&&vertical&&newOutside<4&&(inp.x===-wall.side||newOutside<0)){
    p.x=limit;if(p.vx*wall.side<0)p.vx=0;
    if(!p.stun&&!p.dodge&&inp.x===-wall.side&&p.wallGrip<m.wallGripLimit&&p.wallUsed<m.wallJumpLimit){
     p.wall=wall.side;p.wallGrip++;if(!p.wallContact){p.jumps=2;p.wallContact=wall.side}if(p.vy>m.wallSlide)p.vy=m.wallSlide;
     if(p.wallGrip%9===0)burst(p.x-wall.side*14,p.y+14,'#d4ebff99',3,2);
    }
    break;
   }
  }
 }
 if(!p.wall&&!p.ground&&wasWall)p.wallContact=0;
 if(p.ground&&Math.abs(p.vx)>.5)p.run+=Math.abs(p.vx)*.16;else p.run+=.12;
  const animSpeed=Math.abs(p.vx||0),animMode=!p.ground?'jump':animSpeed>5.1?'run':animSpeed>.75?'walk':'idle';
  if(animMode!==p.animMode){p.animMode=animMode;p.animTime=0}else p.animTime=(p.animTime||0)+1/60;
  if(p.ground)p.airTime=0;else p.airTime=(p.airTime||0)+1;
 updateMatheusAnimation(p);updateDeniAnimation(p);
 if(p.dodge||p.dash||p.stun&&Math.abs(p.vx)+Math.abs(p.vy)>10){p.trail.push({x:oldX,y:oldY,life:9});if(p.trail.length>9)p.trail.shift()}
 p.trail.forEach(t=>t.life--);p.trail=p.trail.filter(t=>t.life>0);
 // O limite de deslocamento coincide com as extremidades físicas do piso.
 p.x=clamp(p.x,STAGE_LEFT,STAGE_RIGHT);
 if(p.y<-185){p.y=-185;p.vy=Math.max(0,p.vy)}
}
function resolveFighterCollision(){
 const [a,b]=players;if(!a||!b||a.out||b.out||a.respawn||b.respawn)return;
 // Corpos só colidem quando suas alturas se sobrepõem; plataformas continuam opcionais.
 if(Math.abs(a.y-b.y)>=58)return;
 const minGap=44,dx=b.x-a.x,overlap=minGap-Math.abs(dx);
 if(overlap>0){
  const dir=dx===0?(a.i===0?1:-1):Math.sign(dx),half=overlap/2;
  a.x=clamp(a.x-dir*half,platforms[0].x+22,platforms[0].x+platforms[0].w-22);b.x=clamp(b.x+dir*half,platforms[0].x+22,platforms[0].x+platforms[0].w-22);
  if(a.vx*dir>0)a.vx=0;if(b.vx*dir<0)b.vx=0;
  const gap=b.x-a.x;if(Math.abs(gap)<minGap){if(a.x<=platforms[0].x+22)b.x=clamp(a.x+minGap,platforms[0].x+22,platforms[0].x+platforms[0].w-22);else if(b.x>=platforms[0].x+platforms[0].w-22)a.x=clamp(b.x-minGap,platforms[0].x+22,platforms[0].x+platforms[0].w-22)}
 }
 a.facing=b.x>=a.x?1:-1;b.facing=a.x>=b.x?1:-1;
}
function roundsInMatch(){return roundFormat==='best1'?1:roundFormat==='best3'?3:5}
function triggerAwakening(p,opponent){if(p.awakened||matchPhase!=='fight')return;p.awakened=true;p.transformGlow=1;matchPhase='awakening';awakeningCutscene=105;p.y=540;p.ground=true;p.attack=null;p.attackBuffer=null;p.chain=null;p.stun=0;p.vx=0;p.vy=0;opponent.attack=null;opponent.attackBuffer=null;opponent.chain=null;opponent.stun=0;opponent.vx=0;opponent.x=clamp(opponent.x+(opponent.x>=p.x?1:-1)*105,STAGE_LEFT,STAGE_RIGHT);opponent.flash=18;burst(p.x,p.y,fighterPalette(p).accent,55,16);rings.push({x:p.x,y:p.y,r:22,life:34,color:fighterPalette(p).accent});shake=18;audio('ko');showToast(fighterPalette(p).name+' · DESPERTAR!',100)}
function startNextRound(){
 roundNumber++;
 players=players.map((old,i)=>{const p=makePlayer(i);p.fighterId=old.fighterId;p.roundsWon=roundWins[i];p.inv=75;return p});
 particles=[];rings=[];floaters=[];hitStop=0;shake=0;finishTimer=0;finishWinner=null;finishLoser=null;finisherAction=null;
 matchPhase='fight';Object.assign(camera,cameraTarget(players));countdown=100;showToast('ROUND '+roundNumber,80);buildHUD();updateHUD();
}
function completeMatch(){matchPhase='complete';state='menu';winner=finishWinner;finisherAction=null;menuPage(fighterPalette(winner).name+' VENCEU!','Partida encerrada.',[['Revanche','',()=>reset(mode)],['Menu principal','',openMenu]])}
function executeFinisher(){
 if(matchPhase!=='finisher'||!finishWinner||!finishLoser||Math.abs(finishWinner.x-finishLoser.x)>100)return;
 const a=finishWinner,b=finishLoser;matchPhase='complete';finishTimer=0;
 finisherAction={fighterId:a.fighterId??a.i,startX:a.x,targetX:b.x,targetY:b.y,time:0,duration:96};
 burst(b.x,b.y,fighterPalette(a).accent,90,19);rings.push({x:b.x,y:b.y,r:25,life:60,color:fighterPalette(a).accent});
 shake=24;audio('ko');showToast('FINALIZAÇÃO · '+fighterPalette(a).name,120);
}
function lifeBarColor(ratio){const t=1-clamp(ratio,0,1),stops=[[0,[117,232,165]],[.5,[255,190,74]],[1,[232,66,72]]];let a=stops[0],b=stops[1];if(t>.5){a=stops[1];b=stops[2]}const local=clamp((t-a[0])/(b[0]-a[0]),0,1);return 'rgb('+a[1].map((v,i)=>Math.round(lerp(v,b[1][i],local))).join(',')+')'}
function drawFightHUD(c){if(state!=='playing'||mode==='training')return;c.save();const barW=Math.min(450,W*.35),barH=25,y=34,leftX=70,rightX=W-70-barW;const drawBar=(p,x,reverse)=>{const pal=fighterPalette(p);c.save();c.shadowColor='#000';c.shadowBlur=13;round(c,x,y,barW,barH,7,'#101521ef','#d9e5f5aa',2);c.shadowBlur=0;const fillW=barW*clamp(p.health/1000,0,1);round(c,reverse?x+barW-fillW:x,y,fillW,barH,6,p.awakened?pal.accent:lifeBarColor(p.health/1000),null);c.fillStyle='#fff';c.font='900 15px system-ui';c.textAlign=reverse?'right':'left';c.fillText(fighterShortName(p),x+(reverse?barW-4:4),y-9);for(let n=0;n<roundsInMatch();n++)circle(c,x+(reverse?barW-8-n*19:8+n*19),y+barH+14,5,n<roundWins[p.i]?pal.accent:'#ffffff35',null);c.restore()};drawBar(players[0],leftX,false);drawBar(players[1],rightX,true);c.textAlign='center';c.fillStyle='#fff';c.font='1000 20px system-ui';c.fillText('ROUND '+roundNumber,W/2,53);c.restore()}
function drawFinisherAction(c){
 const f=finisherAction;if(!f)return;
 const t=clamp(f.time/f.duration,0,1),fade=clamp(Math.sin(Math.PI*t)*1.25,0,1);
 if(fade<=.01)return;
 const x=f.targetX,y=f.targetY-28,dir=Math.sign(f.targetX-f.startX)||1;
 c.save();c.globalAlpha=fade;c.lineCap='round';c.lineJoin='round';
 if(f.fighterId===0){
  c.shadowColor='#8deaff';c.shadowBlur=12;c.strokeStyle='#9cecff';c.lineWidth=7;
  c.beginPath();c.moveTo(x-dir*78,y-58);c.quadraticCurveTo(x-dir*10,y+7,x+dir*76,y+54);c.stroke();
  c.strokeStyle='#f4ffff';c.lineWidth=3;c.beginPath();c.moveTo(x-dir*74,y+48);c.quadraticCurveTo(x+dir*7,y-9,x+dir*72,y-62);c.stroke();
 }else if(f.fighterId===1){
  c.shadowColor='#ff9c50';c.shadowBlur=14;c.strokeStyle='#ffad65';
  for(let i=0;i<4;i++){const offset=(i-1.5)*15;c.globalAlpha=fade*(1-i*.12);c.lineWidth=5-i*.7;c.beginPath();c.moveTo(f.startX,y+offset);c.lineTo(x-dir*(70-i*13),y+offset*.3);c.stroke()}
 }else if(f.fighterId===2){
  c.shadowColor='#c7a5ff';c.shadowBlur=16;c.strokeStyle='#d7c2ff';c.lineWidth=5;
  for(let i=0;i<3;i++){const ox=(i-1)*36;c.beginPath();c.moveTo(x+ox-dir*18,y-72);c.lineTo(x+ox+dir*9,y-35);c.lineTo(x+ox-dir*13,y-9);c.lineTo(x+ox+dir*21,y+28);c.stroke()}
  c.globalAlpha=fade*.45;circle(c,x,y,28,'#c7a5ff',null);
 }else if(f.fighterId===3){
  c.shadowColor='#c6ff74';c.shadowBlur=15;c.strokeStyle='#c6ff74';c.lineWidth=7;
  const radius=24+t*115;c.beginPath();c.ellipse(x,y+30,radius,Math.max(8,radius*.22),0,0,Math.PI*2);c.stroke();
  c.globalAlpha=fade*.3;circle(c,x,y+8,28,'#c6ff74',null);
 }else if(f.fighterId===4){
  c.shadowColor='#b8d7ff';c.shadowBlur=12;c.strokeStyle='#dceaff';c.lineWidth=5;
  for(let i=0;i<3;i++){const pulse=((t*3-i*.23)%1+1)%1,px=x+dir*(i-1)*28,py=y-12+(i%2)*24;c.globalAlpha=fade*(.3+.7*pulse);circle(c,px,py,8+pulse*20,null,'#b8d7ff',4);line(c,px-dir*25,py+10,px,py,'#dceaff',6)}
 }else{
  c.globalAlpha=fade*.35;circle(c,x,y,20,'#ffffff',null);
 }
 c.restore();
}
function drawFinisherPrompt(c){
 if(!finishWinner||!finishLoser)return;
 const at=worldToScreen(finishLoser.x,finishLoser.y-95);
 c.save();c.textAlign='center';c.font='900 17px system-ui';c.fillStyle='#fff';c.shadowColor='#000';c.shadowBlur=8;
 for(let i=0;i<3;i++){const angle=frame*.085+i*Math.PI*2/3;c.fillText('✦',at.x+Math.cos(angle)*25,at.y-42+Math.sin(angle)*7)}
 c.fillText('FINALIZAÇÃO · '+Math.ceil(finishTimer/60)+'s',at.x,at.y-26);
 const near=Math.abs(finishWinner.x-finishLoser.x)<=100;c.font='800 13px system-ui';c.fillText(near?'CLIQUE PARA FINALIZAR':'APROXIME-SE',at.x,at.y);c.restore();
}
function drawAwakeningOverlay(c){c.save();c.fillStyle='rgba(3,7,18,.72)';c.fillRect(0,0,W,H);c.textAlign='center';c.shadowColor='#fff';c.shadowBlur=28;c.fillStyle='#fff';c.font='1000 54px system-ui';c.fillText('DESPERTAR',W/2,H*.43);c.font='900 22px system-ui';c.fillText('PODER LIBERADO',W/2,H*.51);c.restore()}
function physics(){if(state!=='playing')return;if(matchPhase==='finisher'){if(finishTimer>0)finishTimer--;if(finishTimer===0)completeMatch();return}if(matchPhase==='complete'){if(finisherAction){finisherAction.time++;if(finisherAction.time>=finisherAction.duration)completeMatch()}return}if(matchPhase==='roundEnd'){if(finishTimer>0)finishTimer--;if(finishTimer===0)startNextRound();return}if(matchPhase==='awakening'){if(awakeningCutscene>0)awakeningCutscene--;if(awakeningCutscene===0)matchPhase='fight';return}if(mode==='training'){lab.ticks++;if(hitStop)updateLab();}if(toastTime>0&&--toastTime===0)$('toast').classList.remove('show');if(countdown){countdown--;if(countdown===105)showToast('3',55);if(countdown===70)showToast('2',35);if(countdown===35)showToast('1',35);if(countdown===0)showToast('LUTA!',45);return}
 if(hitStop){hitStop--;return}gameTime++;if(gameTime%30===0)updateHUD();
 countComboWindows();const inp=players.map(input);players.forEach((p,i)=>move(p,inp[i]));resolveFighterCollision();
 const pending=[];for(const p of players)for(const q of players)if(hits(p,q))pending.push({p,q,a:p.attack});for(const {p,q,a} of pending){let current=p.attack;p.attack=a;strike(p,q);if(current!==a)p.attack=current}
 if(mode==='training')updateLab();
 
}

// Linhas de corte: traços finos que mostram o caminho das duas lâminas.
// Não são círculos, halos ou cópias sólidas das espadas.
function drawMatheusSlash(c,a,pose){
 if(!pose||pose.stage==='windup')return;
 const heavy=a.kind==='heavy',air=a.air;
 const fade=pose.stage==='active'
  ? .30+.10*Math.sin(Math.PI*pose.progress)
  : clamp((1-pose.progress/.16)*.18,0,.18);
 if(fade<=.02)return;
 const drift=pose.stage==='active'?lerp(-2,4,pose.progress):4;
 let cuts;
 if(a.dir==='neutral'||a.dir==='recovery'){
  // Corte ascendente: os dois rastros partem das empunhaduras e sobem juntos.
  cuts=[
   {s:[25,-34],q:[63,-76],e:[99,-112],w:heavy?1.8:1.25},
   {s:[39,-23],q:[73,-64],e:[107,-92],w:heavy?1.1:.8}
  ];
 }else if(a.dir==='down'||a.dir==='groundPound'){
  // Corte descendente, acompanhando a inclinação das lâminas.
  cuts=[
   {s:[25,-98],q:[65,-54],e:[99,-24],w:heavy?1.8:1.25},
   {s:[39,-86],q:[77,-48],e:[106,-35],w:heavy?1.1:.8}
  ];
 }else if(heavy){
  // O golpe lateral forte cruza as duas espadas em X.
  cuts=[
   {s:[25,-69],q:[57,-52],e:[92,-42],w:1.8},
   {s:[28,-17],q:[58,-46],e:[90,-67],w:1.1}
  ];
 }else{
  // O golpe lateral leve segue as duas lâminas quase paralelas.
  cuts=[
   {s:[24,-48],q:[61,-51],e:[99,-45],w:1.3},
   {s:[26,-20],q:[63,-23],e:[96,-17],w:.85}
  ];
 }
 c.save();
 c.globalAlpha*=fade*(air?.82:1);
 c.lineCap='round';c.lineJoin='round';
 c.shadowColor='#8deaff';c.shadowBlur=heavy?1.6:.8;
 for(let i=0;i<cuts.length;i++){
  const cut=cuts[i],ox=drift+(i?2:0),oy=air?-9:0;
  const sx=cut.s[0]+ox,sy=cut.s[1]+oy;
  const qx=cut.q[0]+ox+pose.progress*1.5,qy=cut.q[1]+oy;
  const ex=cut.e[0]+ox+pose.progress*3,ey=cut.e[1]+oy;
  const gradient=c.createLinearGradient(sx,sy,ex,ey);
  gradient.addColorStop(0,'rgba(108,213,247,0)');
  gradient.addColorStop(.2,'rgba(142,231,255,.34)');
  gradient.addColorStop(.5,'rgba(235,252,255,.72)');
  gradient.addColorStop(.82,'rgba(174,240,255,.52)');
  gradient.addColorStop(1,'rgba(108,213,247,0)');
  c.strokeStyle=gradient;c.lineWidth=cut.w;
  c.beginPath();c.moveTo(sx,sy);c.quadraticCurveTo(qx,qy,ex,ey);c.stroke();
 }
 c.restore();
}
function drawFighter(c,p,portrait=false){
 const pal=fighterPalette(p),phase=p.run||0,matheusReady=(p.fighterId??p.i)===0&&matheusSheets.idle.ready;let speed=Math.abs(p.vx||0),walk=p.ground&&speed>1,bob=portrait||matheusReady?0:walk?Math.sin(phase)*1.8:Math.sin(frame*.06+p.i)*1.3,limb=walk?Math.sin(phase)*9:0,a=p.attack,active=a&&a.t>=a.start&&a.t<a.start+a.active,wind=a&&a.t<a.start;
 c.save();c.translate(p.x,p.y+bob);c.scale(p.facing||1,1);if(p.stun)c.rotate(clamp((p.vx||0)*.016,-.5,.5));if(p.finisherDazed)c.rotate(Math.sin(frame*.14)*.055);if(p.dodge)c.rotate(Math.sin((12-p.dodge)/12*Math.PI)*.45);
 const fighterId=p.fighterId??p.i;
 const usesMatheus=fighterId===0&&drawMatheus(c,p,portrait);
 const usesDeniBoy=fighterId===4&&drawDeniBoy(c,p,portrait);
 if(!usesMatheus&&!usesDeniBoy){
  let outline='#10182b', main=p.flash?damageColor(1000-p.health):pal.body;
  line(c,-10,12,-14-limb,23,pal.dark,11);line(c,10,12,12+limb,23,pal.dark,11);round(c,-22-limb,20,20,10,4,main,outline,3);round(c,4+limb,20,22,10,4,main,outline,3);
  if((p.fighterId??p.i)%2===0){path(c,[[-22,-18],[-9,-23],[16,-19],[24,-6],[17,17],[-17,17],[-24,-4]],main,outline,3);path(c,[[-14,-17],[6,-17],[15,5],[1,13],[-12,2]],pal.dark);path(c,[[4,-16],[-5,-2],[3,-2],[-2,12],[13,-5],[5,-5]],pal.accent);
   line(c,-17,-7,-27,6,pal.dark,10);circle(c,-28,9,8,pal.accent,outline,3);
   let handX=active?37:wind?2:24,handY=active?(a.dir==='neutral'?-30:a.dir==='down'?23:0):wind?-8:9;line(c,16,-8,handX,handY,main,13);circle(c,handX,handY,9,pal.accent,outline,3);
   if(!portrait){let angle=active?(a.dir==='neutral'?-1.35:a.dir==='down'?.65:-.12):wind?-2.15:-.75;c.save();c.translate(handX,handY);c.rotate(angle);round(c,-3,-5,21,10,3,pal.dark,outline,2);path(c,[[11,-8],[47,-5],[59,0],[47,5],[11,8]],'#62ffdb','#d4fff2',2);line(c,17,0,48,0,'#fff',2);c.restore()}
   path(c,[[-17,-38],[-8,-48],[12,-48],[23,-36],[20,-17],[11,-11],[-11,-11],[-22,-21],[-22,-34]],main,outline,3);path(c,[[-19,-36],[-6,-43],[12,-43],[20,-33],[14,-22],[-13,-22]],'#193e60',outline,2);path(c,[[-13,-33],[17,-35],[15,-27],[-10,-27]],pal.accent);line(c,-3,-42,-8,-48,'#f1ffed',2);path(c,[[-24,-32],[-29,-27],[-27,-16],[-19,-20]],pal.accent,outline,2);
  }else{path(c,[[-24,-19],[-14,-25],[18,-22],[26,-9],[21,16],[-19,16],[-27,1]],main,outline,3);path(c,[[-15,-15],[17,-15],[12,9],[-9,11]],pal.dark,outline,1);round(c,-9,-8,21,11,3,pal.accent);line(c,-3,-3,7,-3,'#fff3ca',2);
   line(c,-18,-7,-29,6,pal.dark,13);round(c,-37,-1,19,21,4,main,outline,3);
   let hx=active?43:wind?6:27,hy=active?(a.dir==='neutral'?-35:a.dir==='down'?24:1):wind?-11:7;line(c,18,-7,hx,hy,pal.dark,15);round(c,hx-12,hy-13,30,28,5,main,outline,3);round(c,hx-9,hy-10,22,5,2,pal.accent);line(c,hx+9,hy-3,hx+9,hy+9,'#572f34',3);if(active)line(c,hx+19,hy,hx+34,hy,pal.accent,5);
   path(c,[[-20,-39],[-12,-47],[14,-47],[24,-36],[20,-16],[10,-10],[-13,-11],[-23,-23]],main,outline,3);path(c,[[-18,-41],[15,-41],[22,-33],[18,-24],[-18,-24]],'#381f39',outline,2);path(c,[[-13,-34],[17,-35],[16,-28],[-12,-28]],pal.accent);line(c,-5,-44,10,-44,'#ffe1ad',3);round(c,-27,-32,8,16,3,pal.dark,outline,2);
  }
 }
 if(!usesMatheus&&p.attack&&!portrait){let b=p.attack;if(b.t>=b.start-2&&b.t<b.start+b.active+4){let t=(b.t-b.start+2)/(b.active+6),rr=b.reach*.70,theta=b.dir==='neutral'?-Math.PI/2:b.dir==='down'?Math.PI/3:0;c.save();c.rotate(theta);c.globalAlpha=clamp(1-t*.55,.15,1);c.strokeStyle=pal.accent;c.lineWidth=b.kind==='light'?6:12;c.beginPath();c.arc(4,0,rr,-1.0+t*.7,1.0+t*.7);c.stroke();c.strokeStyle='#fff7dd';c.lineWidth=3;c.beginPath();c.arc(4,0,rr-2,-.75+t*.7,.75+t*.7);c.stroke();c.restore()}}
 if(!portrait&&p.dodge){c.globalAlpha=.6;c.strokeStyle='#d9faff';c.lineWidth=3;c.beginPath();c.ellipse(0,-6,38,48,0,0,Math.PI*2);c.stroke()}
 c.restore()
}
function playerLabel(p){return fighterShortName(p)}
function resizeCanvas(){
 const rect=canvas.getBoundingClientRect();
 const cssW=Math.max(1,Math.min(rect.width,rect.height*(16/9)));
 const cssH=cssW*9/16;
 const dpr=Math.min(window.devicePixelRatio||1,2.5);
 const pixelW=Math.max(1,Math.round(cssW*dpr)),pixelH=Math.max(1,Math.round(cssH*dpr));
 if(canvas.width!==pixelW||canvas.height!==pixelH){canvas.width=pixelW;canvas.height=pixelH}
 ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
}
resizeCanvas();
if(typeof ResizeObserver==='function')new ResizeObserver(resizeCanvas).observe($('game'));
window.addEventListener('resize',resizeCanvas,{passive:true});
function draw(dt){
 updateCamera(dt);ctx.clearRect(0,0,W,H);scenery(ctx);
 ctx.save();if(shake>0){ctx.translate(rand(-shake,shake),rand(-shake,shake));shake*=.82;if(shake<.2)shake=0}
 ctx.translate(W/2,camera.screenY);ctx.scale(camera.z,camera.z);ctx.translate(-camera.x,-camera.y);stage(ctx);
 players.forEach(p=>{if(p.out||p.respawn)return;if(p.awakened){ctx.save();ctx.globalAlpha=.55;circle(ctx,p.x,p.y-28,43+Math.sin(frame*.12)*6,null,fighterPalette(p).accent,5);ctx.globalAlpha=.22;circle(ctx,p.x,p.y-28,57+Math.sin(frame*.09)*8,fighterPalette(p).accent,null);ctx.restore()}for(let t of p.trail){ctx.globalAlpha=t.life/20;circle(ctx,t.x,t.y,26,fighterPalette(p).accent)}ctx.globalAlpha=1;if(p.inv>0&&frame%8<4&&!p.dodge)ctx.globalAlpha=.52;drawFighter(ctx,p);ctx.globalAlpha=1});
 drawFinisherAction(ctx);
 for(let r of rings){ctx.globalAlpha=r.life/28;circle(ctx,r.x,r.y,r.r,null,r.color,4);r.r+=4;r.life--}rings=rings.filter(r=>r.life>0);for(let p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);line(ctx,p.x,p.y,p.x-p.vx*1.3,p.y-p.vy*1.3,p.color,p.size);p.x+=p.vx;p.y+=p.vy;p.vy+=.18;p.vx*=.97;p.life--}particles=particles.filter(p=>p.life>0);ctx.globalAlpha=1;for(let f of floaters){ctx.globalAlpha=clamp(f.life/15,0,1);ctx.font='1000 italic 24px system-ui';ctx.fillStyle=f.color;ctx.textAlign='center';ctx.fillText(f.text,f.x,f.y);f.y-=.7;f.life--}floaters=floaters.filter(f=>f.life>0);ctx.globalAlpha=1;drawLabBoxes(ctx);ctx.restore();drawFightHUD(ctx);if(matchPhase==='finisher')drawFinisherPrompt(ctx);if(matchPhase==='awakening')drawAwakeningOverlay(ctx);
 // Labels and out-of-view markers remain legible regardless of camera zoom.
 if(state==='menu')return;
 players.forEach(p=>{if(p.out||p.respawn)return;const at=worldToScreen(p.x,p.y),head=worldToScreen(p.x,p.y-63);let color=teamColor(p);ctx.font='900 13px system-ui';ctx.textAlign='center';ctx.shadowColor='#000';ctx.shadowBlur=4;
 if(at.x<36||at.x>W-36||at.y<100||at.y>H-32){let x=clamp(at.x,26,W-26),y=clamp(at.y,126,H-26);ctx.shadowBlur=0;circle(ctx,x,y,20,'#101827df',color,3);ctx.fillStyle=color;ctx.fillText(playerLabel(p),x,y+4)}
 else {path(ctx,[[head.x-7,head.y-5],[head.x+7,head.y-5],[head.x,head.y+4]],color,'#111b2b',1);ctx.fillStyle='#fff';ctx.fillText(playerLabel(p),head.x,head.y-10)}ctx.shadowBlur=0})
}
players=[makePlayer(0),makePlayer(1)];buildHUD();updateHUD();openMenu();setTimeout(()=>$('loading').hidden=true,1350);

let last=performance.now(),acc=0,lastPreviewPaint=0;function loop(now){let dt=Math.min(100,now-last);last=now;acc+=dt;let steps=0;while(acc>=1000/60&&steps<6){const frozen=mode==='training'&&state==='playing'&&lab.frozen;if(!frozen||lab.steps>0){if(frozen)lab.steps--;const inHitStop=state==='playing'&&hitStop>0;frame++;physics();if(!inHitStop)pressed.clear();}acc-=1000/60;steps++;}draw(dt);if(state==='menu'&&now-lastPreviewPaint>80){lastPreviewPaint=now;paintMenuPreviews();}requestAnimationFrame(loop)}requestAnimationFrame(loop);
const supported=new Set(bindings.flat());window.addEventListener('keydown',e=>{if(mode==='training'&&!e.repeat&&(e.code==='F7'||e.code==='F8')){e.preventDefault();e.code==='F7'?toggleLabFreeze():stepLab();return;}if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||'')&&e.code!=='Escape')return;if(supported.has(e.code)||e.code==='Escape'||e.code==='Space'){if(!/BUTTON|SELECT/.test(document.activeElement.tagName))e.preventDefault()}if(e.code==='KeyF'&&!e.repeat){e.preventDefault();toggleFullscreen();return}if(e.code==='Escape'&&!e.repeat){if(state==='menu'&&menuBackAction){menuBackAction();return}pause();return}if(supported.has(e.code)){if(!keys.has(e.code))pressed.add(e.code);keys.add(e.code)}});window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();pressed.clear()});
canvas.addEventListener('pointerdown',e=>{if(matchPhase==='finisher'&&finishWinner&&finishLoser){if(Math.abs(finishWinner.x-finishLoser.x)<=100)executeFinisher();return}if(state!=='playing'||e.pointerType==='touch')return;if(e.button===0||e.button===2){e.preventDefault();canvas.focus();pressed.add('Mouse'+e.button)}});canvas.addEventListener('contextmenu',e=>e.preventDefault());$('restart').onclick=()=>state==='menu'?trainingMenu():reset();$('menuBtn').onclick=()=>openMenu();$('pause').onclick=pause;$('sound').onclick=()=>{muted=!muted;$('sound').textContent=muted?'🔇':'🔊';if(!muted)audio('jump')};$('full').onclick=toggleFullscreen;$('exitFull').onclick=toggleFullscreen;document.addEventListener('fullscreenchange',syncFullscreen);
function syncFullscreen(){
 const active=!!document.fullscreenElement,kb=navigator.keyboard;
 // Chrome e Edge podem entregar Escape ao jogo durante a tela cheia.
 try{
  if(active&&typeof kb?.lock==='function'){const p=kb.lock(['Escape']);p?.catch(()=>{});}
  else if(!active&&typeof kb?.unlock==='function')kb.unlock();
 }catch{}
 $('exitFull').hidden=!active;$('full').setAttribute('aria-pressed',String(active));
 $('full').textContent=active?'⛶ Sair da tela cheia':'⛶ Tela cheia';
 resizeCanvas();if(state==='playing')canvas.focus();
}
async function toggleFullscreen(){
 try{
  if(document.fullscreenElement){if(document.exitFullscreen)await document.exitFullscreen();}
  else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
 }catch{} // Se o navegador recusar, o jogo continua na janela.
 syncFullscreen();
}
document.querySelectorAll('[data-key]').forEach(b=>{const k=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(!keys.has(k))pressed.add(k);keys.add(k)});for(let evt of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(evt,()=>keys.delete(k))});

(()=>{
 const choice=document.getElementById('display-choice');if(!choice)return;
 const buttons=[document.getElementById('choose-fullscreen'),document.getElementById('choose-window')];
 let selected=0;
 const focus=i=>{selected=i;buttons.forEach((b,n)=>b.classList.toggle('is-active',n===i));buttons[i].focus({preventScroll:true});};
 const choose=async full=>{
  if(full){try{if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();}catch{}}
  choice.hidden=true;syncFullscreen();if(state==='playing')canvas.focus();
 };
 buttons[0].onclick=()=>choose(true);buttons[1].onclick=()=>choose(false);
 buttons.forEach((b,i)=>b.addEventListener('pointerenter',()=>{selected=i;buttons.forEach((v,n)=>v.classList.toggle('is-active',n===i));}));
 window.addEventListener('keydown',e=>{
  if(choice.hidden)return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','Escape'].includes(e.key)){
   e.preventDefault();e.stopImmediatePropagation();
   if(e.key==='Enter')buttons[selected].click();
   else if(e.key==='Escape')buttons[1].click();
   else focus(1-selected);
  }
 },true);
 focus(0);
})();
window.addEventListener('pagehide',()=>{try{navigator.keyboard?.unlock?.()}catch{}});
