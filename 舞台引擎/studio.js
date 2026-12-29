'use strict';
const groupKeys=['lf','rf','lt','rt'], titles={moon:'月亮与图标',bg:'背景',crowd:'荧光棒',fire:'烟花',cold:'冷焰火',paper:'纸花',lt:'左上灯组',rt:'右上灯组',lf:'左下灯组',rf:'右下灯组'};
const isGroup=k=>groupKeys.includes(k),brightness={moon:'moon',bg:'ambient',crowd:'crowd',fire:'fire',cold:'cold',paper:'paper'};
let useGroupSelection=true,lib=[],songKey='',editSelection=['moon'],handleDrag=null,showGuides=true,snapping=false,tempoTaps=[],hiddenLevel={};
const getMedia=id=>lib.find(x=>x.id===id);
const chosenMask=()=>editSelection.reduce((r,k)=>isGroup(k)?r|(1<<groupKeys.indexOf(k)):r,0);
const dataFor=k=>isGroup(k)?project.rigs[k]:project.stage;
const visible=k=>!!dataFor(k)[isGroup(k)?'enabled':brightness[k]];
// A single undo step covers the moon, halo, audience and any stick cues.
function paintStage(p,pink){
 const g=p.stage;
 Object.assign(g,{custom:1,customGlow:0,stickCustom:1,mc:pink?'#ff66af':'#2373f8',
   colorA:pink?'#ff328a':'#1367ff',colorB:pink?'#ffdcf5':'#eff9ff'});
 for(const e of p.parts)if(e.kind==='stick'){
   e.a=g.colorA;e.b=g.colorB
 }
}
function changePalette(pink){
 if(!project)return;
 if(project.parts.some(e=>e.kind==='stick')&&!confirm('同时更新已有的荧光棒变色点配色？时间和亮度不变，可撤销。'))return;
 remember();paintStage(project,pink);refresh();changed();
 toast(pink?'已切换粉月与粉色荧光棒':'已切换蓝月与蓝色荧光棒')
}
$('tonePink').onclick=()=>changePalette(true);
$('toneBlue').onclick=()=>changePalette(false);
function syncSong(){
 const key=project.song;
 if(songKey===key&&D===project.duration)return;batchIds.clear();
 if(songKey){editSelection=[];useGroupSelection=true}songKey=key;D=project.duration;zoom=D<=30?D:12;start=clamp(project.pos-zoom*.45,0,D-zoom);
 media.pause();song=key==='silent'?silentClock:media;
 song.playbackRate=+$('speed').value;song.volume=+$('vol').value/100;if(song===media){song.src=webMode?stageWeb.url(key):'song.wav?id='+key;song.load()}else media.removeAttribute('src');
 wave=null;tempoTaps=[];
 $('duration').textContent=time(D);
 const name=key==='silent'?(window.stageShow&&D===window.stageShow.duration&&project.events.length?window.stageShowTitle+' · 静音':'无音乐舞台'):getMedia(key)?.title||'本地音乐';
 $('trackTitle').textContent=name;$('tracks').title=name+' · 切换歌曲';document.title='五月天舞台控制台 3 · '+name;
 if(key!=='silent'&&webMode)wave=stageWeb.wave(key);
 else if(key!=='silent')fetch('wave.bin?id='+key).then(r=>r.arrayBuffer()).then(v=>{if(key===songKey){wave=new Uint8Array(v);draw()}});
 jumpList();looping(false)
}
function snapTime(v){
 const step=30/project.stage.bpm,offset=project.stage.offset/1000;
 return round(clamp(snapping?offset+Math.round((v-offset)/step)*step:v,0,D-.015))
}
$('snap').onclick=()=>{snapping=!snapping;$('snap').classList.toggle('on',snapping);toast(snapping?'已吸附到最近半拍':'自由定位')};
function bpm(v){remember();project.stage.bpm=clamp(Math.round(v*10)/10,30,300);refresh();changed()}
$('bpm').onchange=()=>bpm(+$('bpm').value||78);
$('tapBPM').onclick=()=>{
 let now=performance.now();if(now-tempoTaps.at(-1)>2250)tempoTaps=[];
 tempoTaps.push(now);tempoTaps=tempoTaps.slice(-9);
 if(tempoTaps.length>=3){bpm((tempoTaps.length-1)*60000/(now-tempoTaps[0]));toast('测速结果 '+project.stage.bpm+' BPM')}else toast('再按 '+(3-tempoTaps.length)+' 次')
};
const scrollTrack=$('scrollTrack'),thumb=$('scrollThumb');
function updateScrollbar(){
 const w=scrollTrack.clientWidth,n=Math.max(28,w*zoom/D);
 thumb.style.width=n+'px';thumb.style.left=((w-n)*start/Math.max(.001,D-zoom))+'px'
}
let scrolling=null;
scrollTrack.onpointerdown=e=>{
 const r=thumb.getBoundingClientRect();scrolling=e.target===thumb?e.clientX-r.left:r.width/2;
 scrollTrack.setPointerCapture(e.pointerId);scrollTrack.onpointermove(e)
};
scrollTrack.onpointermove=e=>{
 if(scrolling===null)return;
 const dx=e.clientX-scrollTrack.getBoundingClientRect().left-scrolling;
 start=(D-zoom)*clamp(dx/Math.max(1,scrollTrack.clientWidth-thumb.clientWidth),0,1);draw()
};
scrollTrack.onpointercancel=scrollTrack.onpointerup=()=>scrolling=null;
function componentView(){
 $('multi').hidden=true;
 $('editTab').classList.remove('selected');$('globalTab').classList.remove('selected');$('componentTab').classList.add('selected');
 $('globals').hidden=$('inspector').hidden=true;$('panel').hidden=false;document.querySelector('.scroll').scrollTop=0;syncPanel()
}
$('componentTab').onclick=componentView;
function choose(keys,extend=false){
 useGroupSelection=true;
 if(!extend)editSelection=keys;
 else{let next=new Set(editSelection);for(let k of keys){if(next.has(k))next.delete(k);else next.add(k)}editSelection=[...next]}
 componentView();
}
function toggleLayout(){showGuides=!showGuides;$('layout').classList.toggle('on',showGuides);handles()}
$('layout').onclick=toggleLayout;$('allGroups').onclick=()=>choose(groupKeys.slice());
function buildLayers(){
 let box=$('layers');
 for(let [i,k] of ['moon','bg','crowd','cold','paper','fire','lt','rt','lf','rf'].entries()){
  if(i===6)box.insertAdjacentHTML('beforeend','<hr><h5>射灯分组</h5>');
  let row=document.createElement('div');row.className='layer';row.id='layer_'+k;
  let icon=isGroup(k)?'<i class="dot" style="background:'+tones[i-6]+'"></i>':ic({moon:'moon',bg:'mountain',fire:'spark',cold:'spark',paper:'paper',crowd:'crowd'}[k]);
  row.innerHTML='<button>'+icon+titles[k]+'</button><button class="icon" aria-label="开关'+titles[k]+'" title="显示或隐藏"></button>';
  row.firstChild.onclick=e=>choose([k],e.shiftKey||e.ctrlKey);
  row.lastChild.onclick=()=>{
   const key=isGroup(k)?'enabled':brightness[k],d=dataFor(k);
   remember();
   if(d[key]){hiddenLevel[k]=d[key];d[key]=0}
   else d[key]=hiddenLevel[k]||(isGroup(k)||k==='moon'?1:100);
   changed();syncPanel()
  };
  const layer=isGroup(k)||k==='moon'?2:({fire:3,cold:1,paper:1,crowd:0})[k];
  if(layer!==undefined){
   const badge=document.createElement('span');badge.className='zRank';badge.textContent=layer;
   badge.title='固定第 '+layer+' 层 · 0 最靠前';row.insertBefore(badge,row.lastChild)
  }
  box.appendChild(row)
 }
}
buildLayers();
const panel=$('panel'),gm=$('globalMotion');
function node(container,cls,html){
 const div=document.createElement('div');div.className=cls;div.innerHTML=html;container.appendChild(div);return div
}
function markChange(){changed();markLayers()}
function markLayers(){
 for(const k in titles){
  const row=$('layer_'+k);
  row.classList.toggle('picked',editSelection.includes(k));row.classList.toggle('off',!visible(k));
  const icon=visible(k)?'eye':'off';
  if(row.lastChild.dataset.current!==icon){row.lastChild.innerHTML=ic(icon);row.lastChild.dataset.current=icon}
 }
}
function markSwitch(name){
 for(let lb of panel.querySelectorAll('.switch'))if(lb.textContent===name)lb.querySelector('input').checked=true
}
function fields(container,objs){
 function setter(key,x){for(const o of objs){o[key]=x;if(key==='mix')o.stickCustom=1}if(key==='mix')markSwitch('使用自选基础配色');mirrorSettings(objs,key,x)}
 function rangeFor(label,key,min,max,unit='',step=1){
  let line=node(container,'line','<label>'+label+'</label><input aria-label="'+label+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><input class="num" aria-label="'+label+'数值" type="number" min="'+min+'" max="'+max+'" step="'+step+'"><span class="unit">'+unit+'</span>');
  const [el,val]=line.querySelectorAll('input');
  const mixed=objs.some(o=>o[key]!==objs[0][key]);
  el.value=objs[0][key];val.value=mixed?'':el.value;val.placeholder=mixed?'多值':'';range(el);
  let before=null;
  el.oninput=()=>{if(!before)before=snapshot();val.value=el.value;setter(key,+el.value);range(el);markChange()};
  el.onchange=()=>{if(before)remember(before);before=null;el.blur()};
  val.onchange=()=>{remember();el.value=clamp(+val.value,min,max);val.value=el.value;setter(key,+el.value);range(el);markChange()}
 }
 function choice(label,key,items){
  const line=node(container,'line','<label>'+label+'</label><select aria-label="'+label+'"></select>'),sel=line.lastChild;
  for(let [value,name] of items)sel.add(new Option(name,value));
  if(!items.some(([n])=>n===objs[0][key])||objs.some(o=>o[key]!==objs[0][key]))sel.add(new Option('各组不同','mixed',true,true));else sel.value=objs[0][key];
  sel.onchange=()=>{if(sel.value==='mixed')return;remember();setter(key,+sel.value);markChange();syncPanel()}
 }
 function toggle(label,key){
  const el=node(container,'','<label class="switch">'+label+'<input type="checkbox"></label>').querySelector('input');
  el.checked=!!objs[0][key];el.indeterminate=objs.some(o=>o[key]!==objs[0][key]);
  el.onchange=()=>{remember();setter(key,+el.checked);markChange();syncPanel()}
 }
 return [rangeFor,choice,toggle]
}
const railOpts=[[0,'弧形看台'],[1,'水平直轨'],[2,'斜向展开'],[3,'拱形轨道']];
const modeOpts=[[0,'原版扫动'],[1,'跟随 BPM'],[2,'静止 · 保持朝向']];
const flashOpts=[[0,'关闭自动闪烁'],[.5,'每半拍'],[1,'每拍'],[2,'每 2 拍'],[4,'每 4 拍'],[8,'每 8 拍']];
function syncPanel(){
 if(!project)return;
 syncTop();$('bpm').value=project.stage.bpm;handles();markLayers();
 let g=project.stage;
 gm.replaceChildren();
 let [r,s,h]=fields(gm,[g]);
 s('默认轨道','rail',railOpts);s('摆动模式','mode',modeOpts);
 let bm=node(gm,'line','<label>歌曲速度</label><button class="sub">减半</button><button class="sub">加倍</button><button class="sub">此处为正拍</button>');
 const bb=bm.querySelectorAll('button');bb[0].onclick=()=>bpm(g.bpm/2);bb[1].onclick=()=>bpm(g.bpm*2);bb[2].onclick=()=>{remember();g.offset=Math.round(1000*(cursor()%(60/g.bpm)));syncPanel();changed()};
 r('摆动周期','cycle',1,16,'拍');r('节拍偏移','offset',-3000,3000,'ms');
 s('自动闪烁','blink',flashOpts);if(g.blink){r('闪烁深度','depth',0,100,'%');node(gm,'hint','大屏试灯时请先降低闪烁深度，避免连续强闪。')}
 h('片头片尾淡入淡出','endFade');
 if(g.legacy)h('使用已载入的段落编排','legacy');
 node(gm,'','<hr>');
 panel.replaceChildren();
 if(!editSelection.length){node(panel,'hint','点击左侧组件，或在预览里框选灯组。');return}
 const groups=editSelection.filter(isGroup),count=editSelection.length;
 const title=count>1?'已选 '+count+' 个组件':titles[editSelection[0]];
 const head=node(panel,'phead','<b>'+title+'</b><button class="sub push">重置所选</button>');
 head.lastChild.onclick=()=>{
  remember();
  for(const k of editSelection){
   if(isGroup(k)){project.rigs[k]=dup(original.rigs[k]);if(g.mirror)mirrorFrom(k)}
   else{
    const keys={paper:Object.keys(original.stage).filter(k=>k.startsWith('paper')),moon:['mx','my','mr','moon','logo','badge','crownScale','mc','custom','glow','glowColor','customGlow'],bg:['stars','ambient','back','particles','shift','backSpeed'],fire:['fire','fireZoom','fireDensity','fireColor','fireTint','fireX','fireY'],cold:['cold','coldHeight','coldDensity','coldSpread','coldColor','coldTint','coldX','coldY'],crowd:['swing','crowd','stick','colorA','colorB','mix','stickCustom']}[k];
    for(let key of keys)g[key]=original.stage[key]
   }
  }
  markChange();syncPanel()
 };
 if(groups.length){
  const objects=groups.map(k=>project.rigs[k]);[r,s,h]=fields(panel,objects);
  if(count>1)node(panel,'hint',groups.map(k=>titles[k]).join('、')+' · 同时修改所选灯组');
  h('灯组启用','enabled');
  let numbers=[[0,'跟随全局灯数'],[1,'1 盏'],[2,'2 盏'],[3,'3 盏']];
  for(let i=4;i<=8;i++)numbers.push([i,i+' 盏']);
  s('轨道预设','rail',[[-1,'跟随全局 · '+railOpts[g.rail][1]],...railOpts]);
  s('每边灯数','number',numbers);
  railExtras(panel,groups);r('轨道长度','length',30,135,'%');
  s('摆动方式','mode',[[0,'跟随全局'],[1,'原版扫动'],[2,'跟随 BPM'],[3,'静止']]);
  r('水平偏移','x',-760,760,'px');r('垂直偏移','y',-960,960,'px');
  r('朝向','angle',-80,80,'°');r('亮度','level',0,200,'%');r('光束宽度','width',30,200,'%');
  s('颜色','color',[[0,'跟随全局'],[1,'蓝色'],[2,'冰白'],[3,'暖金'],[4,'紫罗兰']]);
  r('摆动幅度','spread',0,200,'%');r('摆动周期','cycle',1,16,'拍');r('相位','phase',-180,180,'°');
  s('自动闪烁','blink',[[0,'跟随全局'],[-1,'关闭'],...flashOpts.slice(1)]);
  r('闪烁深度','depth',0,100,'%');
  node(panel,'hint','拖动可整体平移。使用「跟随 BPM」时可单独设置周期，跟随全局时使用全局周期。')
 }
 [r,s,h]=fields(panel,[g]);
 for(let k of editSelection.filter(k=>!isGroup(k))){
  if(count>1)node(panel,'phead','<b>'+titles[k]+'</b>');
  if(k==='moon'){
   h('显示月亮','moon');h('显示月面图标','logo');
   const badgeRow=node(panel,'badgeRow','<select aria-label="月面图标"></select><button class="sub" id="importBadge" title="静态透明 PNG 或 WebP，最大 16 MB">上传图标</button>');
   const menu=badgeRow.firstChild;
   menu.add(new Option('默认 · 数字 5','builtin'));
   for(const v of lib.filter(a=>a.kind==='badge')){
    const size=v.width&&v.height?' · '+v.width+'×'+v.height:'';
    menu.add(new Option(v.title+size,v.id))
   }
   const missing=g.badge!=='builtin'&&!getMedia(g.badge);
   if(missing)menu.add(new Option('素材缺失 · 暂用默认数字 5',g.badge));
   menu.value=g.badge;menu.onchange=()=>changeBadge(menu.value);
   badgeRow.lastChild.onclick=()=>$('badgeFile').click();
   const note=node(panel,'badgeNote','透明 PNG / WebP · 16 MB 以内<button>恢复默认</button>');
   note.lastChild.disabled=g.badge==='builtin';
   note.lastChild.onclick=()=>changeBadge('builtin');
   r('图标大小','crownScale',25,180,'%');
   const strip=node(panel,'badgeSizes','<span>快捷比例</span>');
   const scaleBox=strip.previousElementSibling;
   for(const pct of [50,70,100,135]){
    let b=document.createElement('button');b.textContent=pct+'%';
    b.onclick=()=>{if(g.crownScale===pct)return;remember();g.crownScale=pct;syncPanel();changed()};
    strip.appendChild(b)
   }
   function markPct(){
    for(const b of strip.querySelectorAll('button'))b.classList.toggle('active',b.textContent===g.crownScale+'%')
   }
   scaleBox.addEventListener('input',markPct);scaleBox.addEventListener('change',markPct);markPct();
   if(!g.moon||!g.logo)node(panel,'hint badgeHint','月面图标已隐藏。勾选「显示月亮」和「显示月面图标」即可预览所设大小。');
   r('半径','mr',24,630,'px');r('水平位置','mx',0,1920,'px');r('垂直位置','my',0,1080,'px');r('月晕强度','glow',0,200,'%');
   let row=node(panel,'line','<label>月面颜色</label><input type="color" aria-label="月面颜色" value="'+g.mc+'">');
   let input=row.lastChild,prev;
   input.oninput=()=>{if(!prev)prev=snapshot();g.mc=input.value;g.custom=1;markSwitch('使用自选颜色');changed()};
   input.onchange=()=>{if(prev)remember(prev);prev=null};
   for(const color of ['#d2e4ff','#1984ff','#af83ff','#feb86b']){
    let b=document.createElement('button');b.className='colorDot';b.style.background=color;b.title=color;
    b.onclick=()=>{remember();g.mc=color;g.custom=1;changed();syncPanel()};row.appendChild(b)
   }
   h('使用自选颜色','custom');colorField(panel,'月晕颜色','glowColor','customGlow');h('单独指定月晕颜色','customGlow');
   node(panel,'hint','图标大小按月面比例调整。拖动右侧圆点可连同月亮一起缩放。按 V 隐藏辅助线。')
  }
  if(k==='bg'){
   let row=node(panel,'bgchoose','<select aria-label="背景素材"></select><button id="importBg" class="sub">导入背景</button>');
   row.firstChild.add(new Option('默认星空','stars'));
   for(let m of lib.filter(x=>['image','video'].includes(x.kind)))row.firstChild.add(new Option((m.kind==='video'?'视频 · ':'图片 · ')+m.title,m.id));
   row.firstChild.value=g.back;row.firstChild.onchange=()=>changeBg(row.firstChild.value);
   row.lastChild.onclick=()=>$('bgFile').click();
   r('背景亮度','ambient',0,150,'%');r('星点亮度','stars',0,160,'%');r('背景微粒','particles',0,160,'%');
   if(getMedia(g.back)?.kind==='video'){r('播放速度','backSpeed',0,250,'%');r('起始偏移','shift',0,Math.max(1,Math.ceil(getMedia(g.back).frames/30)),'秒',.1)}
   node(panel,'hint','导入图片或视频会居中裁满当前画幅，视频循环播放，不使用原声。')
  }
  if(k==='crowd'||partTypes.includes(k))componentTools(k,g,panel,r,h);
 }
}
const overlay=$('handles');
function rect() {
 const r=overlay.getBoundingClientRect(),s=Math.min(r.width/(1920*sx()),r.height/1080);
 return {s,x:(r.width-s*1920*sx())/2,y:(r.height-s*1080)/2,w:r.width,h:r.height,l:r.left,t:r.top}
}
function geometry(){
 const g=project.stage,list=[];
 for(const [i,k] of groupKeys.entries()){
  let top=i>=2,count=project.rigs[k].number||(top?project.config.heads:project.config.beams),r=project.rigs[k];
  if(!visible(k)||count===0)continue;
  let points=railPoints(k,count);
  let mid=points[Math.floor(count/2)];
  list.push({k,points,x:mid.x,y:mid.y,clr:tones[lanes.indexOf(1<<i)]})
 }
 if(g.paper&&editSelection.includes('paper'))list.push({k:'paper',x:960*sx(),y:g.paperY,points:paperRail(g),tag:'纸花'});
 if(g.crowd)list.push({k:'crowd',x:960*sx(),y:1010,tag:'荧光棒'});
 if(g.fire)list.push({k:'fire',x:(310+g.fireX)*sx(),y:300+g.fireY,tag:'烟花'});
 if(g.cold)list.push({k:'cold',x:(373+g.coldX)*sx(),y:890+g.coldY,tag:'冷焰火'});
 if(g.moon)list.push({k:'moon',x:g.mx*sx(),y:g.my,r:g.mr});
 return list
}
function handles(){
 if(!project)return;
 const show=showGuides&&!playing&&!document.fullscreenElement;
 overlay.hidden=!show;if(!show)return;
 const {s,x,y,w,h}=rect(),d=devicePixelRatio||1;
 if(!w||!h)return;
 if(overlay.width!==Math.round(w*d)||overlay.height!==Math.round(h*d)){overlay.width=Math.round(w*d);overlay.height=Math.round(h*d)}
 const c=overlay.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
 c.translate(x,y);c.scale(s,s);c.lineWidth=1.4/s;
 function ring(cx,cy,r,color,fill){
  c.beginPath();c.arc(cx,cy,r,0,2*Math.PI);c.strokeStyle=color;
  if(fill){c.fillStyle=fill;c.fill()}c.stroke()
 }
 for(let z of geometry()){
  const hot=editSelection.includes(z.k);
  if(z.k==='paper'){
   c.save();c.strokeStyle='#ffbadb';c.lineWidth=1.3/s;c.beginPath();
   for(const a of z.points)c.lineTo(a.x,a.y);
   c.stroke();
   for(const a of z.points)ring(a.x,a.y,5/s,'#612740','#ffc8e2');
   const a=z.points[Math.floor((z.points.length-1)/2)],half=project.stage.paperAngle*Math.PI/360;
   c.beginPath();c.moveTo(a.x,a.y);c.arc(a.x,a.y,project.stage.paperRadius,-Math.PI/2-half,-Math.PI/2+half);c.closePath();
   c.fillStyle='#ffacce0f';c.fill();c.strokeStyle='#ffcee289';c.setLineDash([5/s,5/s]);c.stroke();c.restore()
  }else if(z.tag){
   if(hot){
    c.fillStyle='#0b182cef';c.fillRect(z.x-28/s,z.y-10/s,56/s,20/s);
    c.fillStyle='#deefff';c.textAlign='center';c.textBaseline='middle';c.font=(12/s)+'px Microsoft YaHei';c.fillText(z.tag,z.x,z.y)
   }
  }else if(z.k==='moon'){
   if(hot){c.setLineDash([5/s,4/s]);ring(z.x,z.y,z.r,'#c0e6ffcc');c.setLineDash([]);ring(z.x+z.r,z.y,5/s,'#25477d','#daf0ff')}
  }else{
   c.strokeStyle=hot?'#f5fbff':z.clr+'95';c.beginPath();
   for(let a of railPoints(z.k,65))c.lineTo(a.x,a.y);
   c.stroke();
   for(let a of z.points)ring(a.x,a.y,(hot?5:3.8)/s,'#13223c',hot?'#effdff':z.clr);
   if(hot){
    let txt=titles[z.k].slice(0,2),ty=z.y+(z.k.endsWith('t')?17:-17)/s;
    c.fillStyle='#0b182cf2';c.fillRect(z.x-19/s,ty-10/s,38/s,20/s);
    c.fillStyle='#deefff';c.textAlign='center';c.textBaseline='middle';c.font=(12/s)+'px Microsoft YaHei';c.fillText(txt,z.x,ty)
   }
  }
 }
 guides(c,s);
 if(handleDrag?.mode==='box'){
  let q=handleDrag,p=q.last;c.strokeStyle='#b5ddff';c.fillStyle='#509cff44';
  c.fillRect(q.x,q.y,p.x-q.x,p.y-q.y);c.strokeRect(q.x,q.y,p.x-q.x,p.y-q.y)
 }
}
function point(ev){
 const r=rect();return {x:(ev.clientX-r.l-r.x)/r.s,y:(ev.clientY-r.t-r.y)/r.s,s:r.s}
}
function hit(p){
 let best=null,dist=13/p.s;
 for(let z of geometry()){
  if(z.k==='paper'&&Math.abs(p.y-z.y)<12/p.s&&p.x>=z.points[0].x-10/p.s&&p.x<=z.points.at(-1).x+10/p.s)return 'paper';
  if(z.tag){
   if(editSelection.includes(z.k)&&Math.abs(z.x-p.x)<26/p.s&&Math.abs(z.y-p.y)<12/p.s)best=z.k;
   if(z.k==='crowd'&&p.y>=970&&!best)best=z.k
  }else if(z.k==='moon'){
   if(editSelection.includes('moon')&&Math.hypot(p.x-z.x-z.r,p.y-z.y)<11/p.s)return 'size';
   if(!best&&Math.hypot(p.x-z.x,p.y-z.y)<=z.r)best='moon'
  }else{
   let path=railPoints(z.k,65);for(let i=0;i<path.length;i++){
    let u=path[i],v=path[i+1]||u;
    let a=clamp((p.x-u.x)/(v.x-u.x||1),0,1);
    let q=Math.hypot(p.x-u.x-a*(v.x-u.x),p.y-u.y-a*(v.y-u.y));
    if(q<dist){dist=q;best=z.k}
   }
  }
 }
 return best
}
overlay.onpointerdown=e=>{
 if(e.button!==0||!project)return;
 e.preventDefault();let p=point(e),k=e.altKey?null:hit(p);
 const extend=e.shiftKey||e.ctrlKey;
 if(k&&k!=='size'&&(!editSelection.includes(k)||extend))choose([k],extend);
 if(k&&k!=='size'&&!editSelection.includes(k))return;
 overlay.setPointerCapture(e.pointerId);
 handleDrag={...p,grab:k,mode:k==='size'?'size':k?'move':'box',last:p,old:snapshot(),extend,moved:false}
};
overlay.onpointermove=e=>{
 if(!project)return;
 let p=point(e),q=handleDrag;if(!q){let k=hit(p);overlay.style.cursor=k==='size'?'ew-resize':k?'move':'crosshair';return}
 let dx=Math.round(p.x-q.x),dy=Math.round(p.y-q.y);
 if(!q.moved&&Math.hypot(dx,dy)*p.s<3)return;
 q.moved=true;q.last=p;
 if(q.mode==='box'){handles();return}
 let g=project.stage,old=q.old.p;
 if(q.mode==='size')g.mr=clamp(Math.round(Math.hypot(p.x-g.mx*sx(),p.y-g.my)),24,630);
 else moveLayout(q,dx,dy,p.s,e.ctrlKey);
 rev++;handles();frame()
};
overlay.onpointerup=overlay.onpointercancel=e=>{
 let q=handleDrag;handleDrag=null;if(!q)return;
 if(q.mode==='box'){
  let p=q.last;
  if(!q.moved){if(!q.extend)choose(['bg']);handles();return}
  let minX=Math.min(p.x,q.x),maxX=Math.max(p.x,q.x),minY=Math.min(p.y,q.y),maxY=Math.max(p.y,q.y);
  let found=geometry().filter(z=>(z.points||[z]).some(v=>v.x>=minX&&v.x<=maxX&&v.y>=minY&&v.y<=maxY)).map(z=>z.k);
  choose(found,q.extend)
 }else if(q.moved){remember(q.old);syncPanel();changed()}
 handles()
};
overlay.ondblclick=()=>toggle();
new ResizeObserver(handles).observe($('stage'));document.addEventListener('fullscreenchange',handles);
function changeBadge(key){
  remember();Object.assign(project.stage,{badge:key,moon:1,logo:1});
  choose(['moon']);changed()
}
function changeBg(key){
 remember();project.stage.back=key;project.stage.shift=0;project.stage.backSpeed=100;
 if(key!=='stars'){project.stage.stars=0;project.stage.particles=0}
 else{project.stage.stars=100;project.stage.particles=100}
 choose(['bg']);changed()
}
function setupParams(){
 const list=$('paramsList');
 api('params').then(arr=>{
  list.replaceChildren();list.add(new Option('通用默认参数','generic'));for(let x of arr)list.add(new Option((x.startsWith('内置_')?'内置 · ':'')+x.slice(3,-5),x));if(arr.length)list.selectedIndex=1
 });
 $('paramsSave').onclick=async()=>{
  await api('preset',{show:project,label:$('label').value});
  dlg.close();toast('已保存舞台参数，不包含歌曲和时间轴')
 };
 $('paramsApply').onclick=async()=>{
  let p=list.value==='generic'?original:await api('apply',{name:list.value});
  remember();let g=project.stage;
  project.stage={...dup(original.stage),...dup(p.stage),bpm:g.bpm,offset:g.offset,legacy:g.legacy};
  project.config=dup(p.config);project.rigs=dup(p.rigs);changed();refresh();dlg.close();toast('已应用舞台参数，当前歌曲和灯点不变')
 }
}
function changeSong(id){
 pause();
 dialog('切换歌曲','<p id="newName"></p><p>切换前会自动备份当前方案。新歌曲按实际时长建立时间轴，BPM 为估计值，可手动修改。</p><div class="line"><label><input type="checkbox" id="keepLook" checked>沿用画幅、组件和灯组参数</label></div><div class="line"><label><input type="checkbox" id="keepTimes">保留新时长范围内的灯点和组件事件</label></div><div class="line"><button id="cancelSong" class="sub">取消</button><button id="doSong" class="primary push">切换并试听</button></div>');
 $('newName').textContent=getMedia(id).title;
 $('cancelSong').onclick=()=>dlg.close();
 $('doSong').onclick=async()=>{
  $('doSong').disabled=true;
  try{
   const p=await api('fresh',{id});
   if($('keepLook').checked){
    Object.assign(p.stage,dup(project.stage),{bpm:p.stage.bpm,legacy:0,mode:1,offset:0});
    p.config=dup(project.config);p.rigs=dup(project.rigs)
   }
   if($('keepTimes').checked){p.markers=dup((project.markers||[]).filter(m=>m.at<p.duration));p.events=dup(project.events.filter(e=>e.at<p.duration));p.parts=dup(project.parts.filter(e=>e.at<p.duration))}
   await copyPlan('切歌备份');remember();project=p;resetEditSession();preset=newPreset();
   syncSong();tabs(true);refresh();seek(0,true);changed();dlg.close();toast('已切换，当前速度 '+project.stage.bpm+' BPM');play()
  }catch(e){$('doSong').disabled=false;$('newName').textContent=e.message}
 }
}
$('tracks').onclick=()=>{
 pause();dialog('本地音乐库','<div class="librow"><select id="libSongs" aria-label="歌曲"></select><button class="sub" id="importTrack">导入音乐</button></div><p>音频只在本机处理。选「方案」可恢复带编排的完整工程。</p><div class="line"><button class="primary push" id="selectSong">选择歌曲</button></div>');

 for(let v of lib.filter(k=>k.kind==='audio'))$('libSongs').add(new Option(v.title+' · '+time(v.duration,false),v.id));
 if(!$('libSongs').options.length){
  $('libSongs').add(new Option('暂未导入音乐',''));$('libSongs').disabled=true;$('selectSong').disabled=true
 }
 if(project.song!=='silent')$('libSongs').value=project.song;$('importTrack').onclick=()=>$('audioFile').click();$('selectSong').onclick=()=>changeSong($('libSongs').value)
};
$('pickAudio').onclick=()=>$('audioFile').click();
for(let [id,kind] of [['audioFile','audio'],['bgFile','bg'],['badgeFile','badge']]){
 $(id).onchange=async()=>{
  const f=$(id).files[0];if(!f)return;$(id).value='';if(kind==='badge'&&f.size>16*1024*1024)return toast('图标文件不能超过 16 MB');pause();
  dialog('正在导入本地素材','<p id="uploadName"></p><progress></progress><span class="hint">正在转换格式，请稍候。视频耗时取决于素材长度。</span>');
  $('uploadName').textContent=f.name;
  const holder=$('uploadName');
  try{
   let a;
   if(webMode)a=await stageWeb.ingest(f,kind);
   else{const res=await fetch('api/import?kind='+kind+'&file='+encodeURIComponent(f.name),{method:'POST',body:f});
   a=await res.json();if(!res.ok)throw Error(a.error)}
   lib.push(a);
   if(!dlg.open||$('uploadName')!==holder){toast('已导入至素材库');return}
   if(kind==='audio')changeSong(a.id);else{dlg.close();if(kind==='badge')changeBadge(a.id);else changeBg(a.id)}
  }catch(e){dialog('导入失败','<p id="bad"></p>');$('bad').textContent=e.message}
 }
}

