'use strict';
// Reuse the desktop sky shader. The browser composites the crowd, sparks and
// star field on a 2D canvas so captureStream never records editor handles.
async function createWebStage(seed,assets,invalidate){
 const surface=document.createElement('canvas'),plate=document.createElement('canvas');
 const rear=document.createElement('canvas');
 const moon=new Image();moon.src=seed.moon;await moon.decode();
 let gl=surface.getContext('webgl2',{alpha:false,antialias:false}),program;
 const textures={},uniforms=new Map(),images=new Map();
 let previousVideo=null;
 const rng=(()=>{let s=1567;return ()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)})();
 const particles=Array.from({length:2600},()=>Array.from({length:7},rng));
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
 const ease=v=>v<=0?0:v>=1?1:v*v*(3-2*v);
 const tau=Math.PI*2;
 function shader(type,code){
  const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s)
 }
 function uniform(name){
  if(!uniforms.has(name))uniforms.set(name,gl.getUniformLocation(program,name));
  return uniforms.get(name)
 }
 function put(name,...values){gl['uniform'+values.length+'f'](uniform(name),...values)}
 function texture(key,image,repeat=false){
  const slot=textures[key]??={tex:gl.createTexture(),unit:Object.keys(textures).length};
  gl.activeTexture(gl.TEXTURE0+slot.unit);gl.bindTexture(gl.TEXTURE_2D,slot.tex);
  gl.uniform1i(uniform(key),slot.unit);
  if(image===slot.image&&image!==plate&&image!==rear)return;
  slot.image=image;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,key==='badgeTexture');
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,key==='badgeTexture'?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
  if(key==='badgeTexture')gl.generateMipmap(gl.TEXTURE_2D)
 }
 if(gl)try{
  program=gl.createProgram();
  shader(gl.VERTEX_SHADER,'#version 300 es\nout vec2 uv;uniform float ratio;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=vec2((p.x-.5)*ratio+.5,1.-p.y);gl_Position=vec4(2.*p-1.,0.,1.);}');
  shader(gl.FRAGMENT_SHADER,seed.sky.replace('#version 430','#version 300 es\nprecision highp float;\nprecision highp int;').replace('texture(plate,uv)','texture(plate,vec2((uv.x-.5)/ratio+.5,uv.y))').replace('texture(rearFire,uv)','texture(rearFire,vec2((uv.x-.5)/ratio+.5,uv.y))').replace('in vec2 uv;','in vec2 uv;uniform float ratio;'));
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const pix=new ImageData(512,512);
  for(let i=0;i<pix.data.length;i+=4){pix.data[i]=rng()*256;pix.data[i+3]=255}
  texture('noiseTex',pix,true);texture('moon',moon);
  texture('badgeTexture',moon);texture('plate',moon);texture('rearFire',moon)
 }catch(e){console.warn('WebGL',e.message);gl=null}
 function asset(key){
  const a=assets.get(key);if(!a)return null;
  if(!images.has(key)){
   const video=a.meta.kind==='video',el=video?document.createElement('video'):new Image();
   if(video){el.loop=true;el.muted=true;el.playsInline=true;el.onloadeddata=invalidate;el.onseeked=invalidate}
   else el.onload=invalidate;
   el.src=a.url;images.set(key,el)
  }
  const el=images.get(key);return (el.videoWidth?el.readyState>=2:el.naturalWidth)?el:null
 }
 function background(g,w,h,s,rate){
  const el=asset(g.back);
  if(previousVideo&&previousVideo!==el)previousVideo.pause();
  if(!el)return false;
  if(el.videoWidth){
   previousVideo=el;
   const target=(g.shift+s*g.backSpeed/100)%el.duration;
   const v=rate*g.backSpeed/100;
   if(!el.seeking&&Math.abs(el.currentTime-target)>(v?.12:.025))el.currentTime=target;
   if(v>0){el.playbackRate=Math.max(.0625,v);if(el.paused)el.play().catch(()=>{})}else el.pause()
  }
  const k=plate.getContext('2d');
  if(plate.width!==w||plate.height!==h){plate.width=w;plate.height=h}
  const iw=el.videoWidth||el.width,ih=el.videoHeight||el.height,scale=Math.max(w/iw,h/ih);
  k.fillStyle='#000';k.fillRect(0,0,w,h);k.drawImage(el,(w-iw*scale)/2,(h-ih*scale)/2,iw*scale,ih*scale);
  if(gl)texture('plate',plate);
  return true
 }
 function lamps(p,s){
  const flash=[0,0,0,0],bank=[1,1,1,1],gain=p.config.master/100;
  let fan=0,hit=0;
  for(const e of p.events){
   if(e.mute||s<span(e)[0]-.034||s>span(e)[1]+.034)continue;
   if(e.crop&&(s<e.at||s>=span(e)[1]))continue;
   const rise=e.rise/1000,tail=e.fade/1000,hold=Math.max(e.hold/1000,rise+tail+e.hold/1000<.034?1/30:0);
   const n=['repeat','chase'].includes(e.type)?e.count:1;
   for(let i=0;i<n;i++){
    let mask=e.bank;
    if(e.type==='chase'){
     let a=mask&5,b=mask&10;
     if(!a||!b){a=mask&3;b=mask&12}
     if(a&&b)mask=i%2?b:a
    }
    const dt=s-originTime(e)-i*e.interval/1000;
    const v=e.power*.01*ease(1+dt/Math.max(.00001,rise))*ease(1-(dt-hold)/Math.max(.00001,tail));
    if(e.type==='fan'){
     fan=Math.max(fan,Math.min(1,e.power*.01*gain)*ease((dt+rise+.42)/(.42+rise))*ease(1-(dt-hold-tail)/1.74));
     hit=Math.max(hit,Math.min(1,v*gain))
    }
    for(let k=0;k<4;k++)if(mask&(1<<k)){
     if(e.type==='dark')bank[k]=Math.min(bank[k],1-v);
     else flash[k]=Math.max(flash[k],Math.min(1,v*gain))
    }
   }
  }
  return {flash,bank,fan,hit}
 }
 function scene(p,s,u,badge,back,light,pulse){
  const g=p.stage,c=p.config,beat=(s-.001*g.offset)*g.bpm/60;
  const glow=rgb(g.customGlow?g.glowColor:g.mc);
  for(const [key,v] of Object.entries({t:s,ratio:u,pulse,house:.79+.14*pulse,beam:.78+.32*pulse,force:.66+.28*pulse,nebula:.85,aurora:.42,breath:.45,build:1,ride:.75,wide:1,ridge:1,hit:light.hit,setFan:light.fan,badgeScale:g.crownScale*.01}))put(key,v);
  put('sphere',(g.mx-960)*u/1080,(g.my-540)/1080,g.mr/1080);
  put('orb',g.moon,g.logo,g.custom,g.glow*.01);put('orbTint',...rgb(g.mc));put('lunarGlow',...glow,+(g.customGlow||g.custom));
  if(badge){texture('badgeTexture',badge);const m=Math.max(badge.width,badge.height);put('badgeSize',badge.width/m,badge.height/m)}
  else put('badgeSize',0,0);
  put('backdrop',+back,g.ambient/100);put('sweepClock',g.offset*.001,g.bpm/60);
  put('flash',...light.flash);put('bankGain',...light.bank);put('desk',c.base*.01,c.width*.01,c.beams,c.heads);put('design',c.spread*.01,c.speed*.01,c.tint,c.duck);
  const coords=new Float32Array(64),pans=[],counts=[];
  groupKeys.forEach((k,i)=>{
   const r=p.rigs[k],n=r.number||(i<2?c.beams:c.heads),blink=r.blink||g.blink;
   counts.push(n);pans.push(Math.sin(tau*(beat/(r.mode?r.cycle:g.cycle)+r.phase/360)));
   const q=((beat/blink+r.phase/360)%1+1)%1;
   const flicker=blink>0?1-(r.blink?r.depth:g.depth)*.01*(1-ease(1-q/.43)):1;
   put('origin['+i+']',r.x*u/1080,r.y/1080,r.level*.01*r.enabled*flicker,r.width*.01);
   put('props['+i+']',Math.tan(Math.PI*r.angle/180),r.spread*.01,r.mode?r.mode-1:g.mode,r.color);
   if(n)railPoints(k,n).forEach((a,j)=>coords.set([Math.abs(a.x-(960+r.x)*u)/1080,(a.y-r.y-540)/1080],i*16+j*2))
  });
  gl.uniform2fv(uniform('tracks[0]'),coords);put('groupCount',...counts);put('panBeat',...pans);
  gl.drawArrays(gl.TRIANGLES,0,3)
 }
 function fallback(ctx,p,s,u,badge,back,light,hasFire){
  const g=p.stage,w=1920*u;
  ctx.fillStyle='#061838';ctx.fillRect(0,0,w,1080);
  if(back){ctx.globalAlpha=clamp(g.ambient/100,0,1);ctx.drawImage(plate,0,0,w,1080)}
  ctx.globalCompositeOperation='lighter';
  if(hasFire){ctx.globalAlpha=1;ctx.drawImage(rear,0,0,w,1080)}
  groupKeys.forEach((key,i)=>{
   const r=p.rigs[key],n=r.number||(i<2?p.config.beams:p.config.heads);
   if(!n||!r.enabled)return;
   ctx.fillStyle=['#58aeff','#316dff','#eefaff','#ffbc5e','#995dff'][r.color||p.config.tint];
   const angle=(r.mode||g.mode+1)===3?0:Math.sin((s-.001*g.offset)*tau*g.bpm/60/(r.mode?r.cycle:g.cycle)+r.phase*tau/360)*.37*r.spread*p.config.spread/10000;
   const direction=Math.tan(r.angle*Math.PI/180)+angle*(i%2===0?-1:1);
   for(const pos of railPoints(key,n)){
    const target=pos.x+direction*850,dy=i<2?-850:850;
    ctx.globalAlpha=clamp((p.config.base*.0009+light.flash[i]*.41)*r.level/100*light.bank[i],0,1);
    ctx.beginPath();ctx.moveTo(pos.x,pos.y);ctx.lineTo(target-28,pos.y+dy);ctx.lineTo(target+28,pos.y+dy);ctx.fill();
    ctx.beginPath();ctx.arc(pos.x,pos.y,8,0,tau);ctx.fill()
   }
  });
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  if(!g.moon)return;
  const x=g.mx*u,y=g.my,r=g.mr;
  const c=g.custom?g.mc:'#3387ff',grad=ctx.createRadialGradient(x-r*.35,y-r*.35,0,x,y,r);
  grad.addColorStop(0,'#b6e3ff');grad.addColorStop(.5,c);grad.addColorStop(1,'#0a2362');
  ctx.fillStyle=grad;ctx.shadowColor=g.customGlow?g.glowColor:c;ctx.shadowBlur=60*g.glow/100;
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();ctx.shadowBlur=0;
  if(!g.logo)return;
  ctx.save();ctx.translate(x,y);ctx.scale(r*g.crownScale*.00385,r*g.crownScale*.00385);
  if(badge){
   const m=Math.max(badge.width,badge.height);ctx.drawImage(badge,-badge.width/m,-badge.height/m,badge.width*2/m,badge.height*2/m)
  }else{
   ctx.strokeStyle='white';ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=.25;
   ctx.stroke(new Path2D('M.442 -.82H-.452L-.548 -.18H.048A.5 .5 0 0 1 .048 .82H-.08A.52 .52 0 0 1 -.53033 .56'))
  }
  ctx.restore()
 }
 function stars(ctx,g,w,s){
  ctx.fillStyle='#d0eaff';ctx.globalCompositeOperation='lighter';
  for(const [a,b,c,d,e] of particles.slice(0,850)){
   const x=(a+s*.0008*d)%1*w,y=(b+s*.001*c)%1*1080;
   if(g.moon&&Math.hypot(x-g.mx*w/1920,y-g.my)<g.mr+1)continue;
   ctx.globalAlpha=clamp(g.stars*.01*(.42+.38*Math.sin(s*c*3+e*tau))*d,0,1);
   ctx.fillRect(x,y,1+c*2,1+c*2)
  }
  ctx.strokeStyle='#88ceff';ctx.lineWidth=1.8;
  for(let i=0;i<5;i++){
   const q=(s+i*3.4)%8;if(q>1.1)continue;
   const x=(particles[i][0]*.8+.2)*w-q*400,y=particles[i][1]*380+q*200;
   if(g.moon&&Math.hypot(x-g.mx*w/1920,y-g.my)<g.mr+90)continue;
   ctx.globalAlpha=clamp(.004*g.particles*Math.sin(q*2.85),0,1);
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+80,y-40);ctx.stroke()
  }
 }
 function fireworks(ctx,g,parts,s,u,kind){
  if(!g[kind])return false;
  ctx.globalCompositeOperation='lighter';
  {
   const e=parts.findLast(a=>a.kind===kind&&s>=a.at&&s<span(a)[1]);
   if(!e)return false;
   const dt=s-originTime(e),power=g[kind]*e.power*.0001*ease((e.dur-dt)/.24);
   const color=g[kind+'Color'];
   ctx.lineCap='round';ctx.lineWidth=2.5;
   if(kind==='fire'){
    for(let i=0;i<5;i++){
     const time=dt-i*.51;if(time<0)continue;
     const age=time%2.55,index=i+Math.floor(time/2.55)*5;
     const x=([310,1600,560,1380,1000][i]+g.fireX)*u,y=140+particles[index%100][1]*290+g.fireY;
     ctx.strokeStyle=g.fireTint?color:['#ffb563','#b7dfff','#ffefe3'][index%3];
     ctx.globalAlpha=clamp(power*ease(1-age/2.55),0,1);
     ctx.beginPath();
     for(let j=0;j<g.fireDensity*1.65;j++){
      const [a,b,c,d]=particles[i*180+j],r=(1-Math.exp(-age*2))*g.fireZoom*(1+b*1.7);
      const dx=Math.cos(a*tau)*r,dy=Math.sin(a*tau)*r,z=age*age*43;
      ctx.moveTo(x+dx*(.89+c*.08),y+dy*(.89+c*.08)+z-4*d);ctx.lineTo(x+dx,y+dy+z)
     }
     ctx.stroke()
    }
   }else{
    ctx.strokeStyle=g.coldTint?color:'#e3f5ff';ctx.lineWidth=2;
    for(let i=0;i<6;i++){
     const x=([373,570,755,1165,1350,1547][i]+g.coldX)*u,y=890+g.coldY;
     ctx.globalAlpha=clamp(power,0,1);ctx.beginPath();
     for(let j=0;j<g.coldDensity*1.2;j++){
      const [a,b,c]=particles[i*135+j],age=(dt+a*1.35)%1.35;
      if(age>dt)continue;
      const dx=(b-.5)*age*g.coldSpread*1.75,dy=age*(age*392-430-c*300)*g.coldHeight*.01;
      ctx.moveTo(x+dx,y+dy);ctx.lineTo(x+dx*.97,y+dy-4-c*6)
     }
     ctx.stroke()
    }
   }
  }
 }
 // Same launch indices, drag and flutter as paper_data in scene/stage.py.
 function paperBurst(ctx,g,parts,s,w){
  const e=parts.findLast(a=>a.kind==='paper'&&s>=a.at&&s<span(a)[1]);
  if(!g.paper||!e)return;
  const dt=s-originTime(e),rate=Math.round(g.paperDensity*.6);
  const stop=Math.min(Math.ceil(e.dur*rate),Math.floor(dt*rate)+1);
  const palette=Array.from({length:g.paperColors},(_,i)=>rgb(g['paperC'+(i+1)]));
  ctx.save();ctx.globalCompositeOperation='source-over';
  for(const [nozzle,pt] of paperRail(g).entries()){
   for(let i=Math.max(0,Math.floor((dt-3)*rate));i<stop;i++){
    function rand(k){
     const v=((i*8+nozzle)*127+k*8191+713)%65521;
     return ((v*v*31+v*719)%65521)/65521
    }
    const age=dt-i/rate,angle=(rand(1)-.5)*g.paperAngle*Math.PI/180;
    const radius=g.paperRadius*(.62+.48*rand(2)),phase=rand(3)*tau;
    const lift=1-Math.exp(-4.6*age),flutter=1-Math.exp(-2*age);
    const x=pt.x+Math.sin(angle)*radius*lift+flutter*(36*Math.sin(phase+age*5)+age*(rand(4)-.5)*90);
    const y=pt.y-Math.cos(angle)*radius*lift+age*age*(91+42*rand(5))+flutter*16*Math.sin(phase+age*6);
    if(y>1100||x< -15||x>w+15)continue;
    const flip=.22+.78*Math.abs(Math.cos(phase+age*(6+rand(6)*6)));
    const size=4.6+rand(7)*4.3;
    const col=palette[(i+nozzle)%palette.length];
    ctx.globalAlpha=clamp((3-age)*2.8,0,1)*e.power*.01;
    ctx.fillStyle='rgb('+col.map(v=>Math.round(v*255*(.71+.29*flip)*g.paper*.01)).join(',')+')';
    ctx.save();ctx.translate(x,y);ctx.rotate(phase+age*(rand(8)-.5)*11);
    if(g.paperShape){ctx.beginPath();ctx.ellipse(0,0,size*.82*flip,size*.82,0,0,tau);ctx.fill()}
    else ctx.fillRect(-size*.45*flip,-size,size*.9*flip,size*2);
    ctx.restore()
   }
  }
  ctx.restore()
 }
 function crowd(ctx,g,parts,w,s){
  if(!g.crowd)return;
  const base=[...rgb(g.stickCustom?g.colorA:'#1877ff'),...rgb(g.stickCustom?g.colorB:'#d9f5ff'),1];
  let from=base,to=base,start=0,dur=0;
  const at=x=>from.map((v,i)=>v+(to[i]-v)*(dur?ease((x-start)/dur):1));
  for(const e of parts)if(e.kind==='stick'&&e.at<=s){
   from=at(e.at);to=[...rgb(e.a),...rgb(e.b),e.power*.01];start=e.at;dur=e.dur
  }
  const palette=at(s),colors=[0,3].map(j=>'rgb('+palette.slice(j,j+3).map(v=>Math.round(v*255))+')');
  ctx.lineCap='round';
  const phase=(s-.001*g.offset)*Math.PI*g.bpm/60;
  for(let i=0;i<2000;i++){
   const [a,b,c,d,f,h,j]=particles[i],z=b*b,x=w*a,y=945+z*167-53*(a-.5)**2;
   const theta=.77*Math.sin(phase+.28*Math.sin(a*19)+.45*(c-.5))*g.swing/100;
   const length=(6+z*35)*(.74+d*.5)*g.stick/100;
   const dx=Math.sin(theta)*length,dy=Math.cos(theta)*length;
   ctx.strokeStyle=colors[+(j<g.mix*.01)];
   const gain=clamp(palette[6]*g.crowd*.01*(.21+h*.64)*(.85+.14*Math.cos(s*3+f*6)),0,1);
   ctx.beginPath();ctx.moveTo(x+dx*.6,y-dy*.4);ctx.lineTo(x+dx*1.6,y-dy*1.4);
   ctx.globalAlpha=gain*.22;ctx.lineWidth=4+z*8;ctx.stroke();
   ctx.globalAlpha=gain;ctx.lineWidth=1+z*3;ctx.stroke()
  }
 }
 function draw(canvas,p,s,width,height,rate){
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  const ctx=canvas.getContext('2d',{alpha:false}),g=p.stage,u=g.format%2?.75:1,w=1920*u;
  const light=lamps(p,s),badge=asset(g.badge),back=background(g,width,height,s,rate);
  const parts=p.parts.filter(e=>!e.mute).sort((a,b)=>a.at-b.at);
  const pulse=(assets.get(p.song)?.wave?.[Math.floor(s*100)]??127.5)/255;
  ctx.save();ctx.scale(width/w,height/1080);
  // Render layer 3 separately so the stage and the moon occlude it.
  const hasFire=g.fire>0&&parts.some(a=>a.kind==='fire'&&s>=a.at&&s<span(a)[1]);
  if(hasFire){
   if(rear.width!==width||rear.height!==height){rear.width=width;rear.height=height}
   const sky=rear.getContext('2d',{alpha:false});
   sky.save();sky.clearRect(0,0,width,height);sky.scale(width/w,height/1080);
   fireworks(sky,g,parts,s,u,'fire');sky.restore()
  }
  if(gl){
   if(hasFire)texture('rearFire',rear);
   put('rearEnabled',+hasFire);
   if(surface.width!==width||surface.height!==height){surface.width=width;surface.height=height;gl.viewport(0,0,width,height)}
   scene(p,s,u,badge,back,light,pulse);ctx.drawImage(surface,0,0,w,1080)
  }else fallback(ctx,p,s,u,badge,back,light,hasFire);
  stars(ctx,g,w,s);
  fireworks(ctx,g,parts,s,u,'cold');
  paperBurst(ctx,g,parts,s,w);
  crowd(ctx,g,parts,w,s);
  if(g.endFade){
   ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';
   ctx.globalAlpha=clamp(1-Math.min(s/Math.min(.88,p.duration*.12),(p.duration-.025-s)/Math.min(.79,p.duration*.12)),0,1);
   ctx.fillRect(0,0,w,1080)
  }
  ctx.restore()
 }
 return {draw,gl:!!gl}
}
