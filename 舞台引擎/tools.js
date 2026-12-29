'use strict';
const partTypes=['fire','cold','paper','stick'],partLabels={fire:'烟花',cold:'冷焰火',paper:'纸花',stick:'荧光棒'},allItems=()=>[...project.events,...project.parts],nextId=()=>Math.max(0,...allItems().map(e=>e.id))+1;
let batchIds=new Set(),batchDrag=null;
const silentClock={
 value:0,rate:1,started:0,running:false,
 get currentTime(){return this.value+(this.running?(performance.now()-this.started)*this.rate/1000:0)},
 set currentTime(v){this.value=v;this.started=performance.now()},
 get playbackRate(){return this.rate},
 set playbackRate(v){this.currentTime=this.currentTime;this.rate=v},
 pause(){this.currentTime=this.currentTime;this.running=false},
 play(){this.started=performance.now();this.running=true;return Promise.resolve()}
};
const sx=()=>project.stage.format%2?.75:1;
const pair=k=>({lf:'rf',rf:'lf',lt:'rt',rt:'lt'})[k];
function syncTop(){
 let g=project.stage;$('sNow').hidden=g.format<4;$('sNow').value=g.format<4?'saved':g.format;$('sNow').textContent=sizeLabel(g);$('sizePreset').value=g.format;
 for(const k of ['mirror','magnet'])$(k).classList.toggle('on',!!project.stage[k])
}
$('sizePreset').onchange=()=>{if($('sizePreset').value==='custom'){syncTop();requestSize();return}remember();project.stage.format=+$('sizePreset').value;$('sizePreset').blur();refresh();changed()};
const sizes=[[1920,1080],[1440,1080],[1280,720],[960,720]];
function sizeLabel(g){
 let [w,h]=sizes[g.format]||[g.units*(g.format===4?32:8),g.units*(g.format===4?18:6)];
 return (g.format%2?'4:3':'16:9')+' · '+w+'×'+h
}
function requestSize(){
 const g=project.stage;
 pause();dialog('自定义视频尺寸','<div class="line"><label>画幅</label><select id="sRatio"><option value="0">16:9　宽屏</option><option value="1">4:3　标准</option></select></div><div class="line"><label>宽</label><input id="sW" type="number" aria-label="视频宽度"><label>高</label><input id="sH" type="number" aria-label="视频高度"></div><div id="sHint"></div><span class="hint">修改宽或高，另一边按比例联动，自动取最近的偶数尺寸。最高 2160 行，超过 1080 行时由 1080 行画面放大。</span><div class="line"><button id="sOK" class="primary push">应用尺寸</button></div>');
 let ratio=$('sRatio'),w=$('sW'),h=$('sH'),u;
 ratio.value=g.format%2;h.value=sizes[g.format]?.[1]||g.units*(+ratio.value?6:18);
 function calc(byWidth,finish){
  const [a,b]=+ratio.value?[8,6]:[32,18];
  u=clamp(Math.round(byWidth?w.value/a:h.value/b),180/b,2160/b);
  if(!byWidth||finish)w.value=u*a;if(byWidth||finish)h.value=u*b;
  $('sHint').textContent='输出 '+sizeLabel({format:4 + +ratio.value,units:u})+' px';
 }
 w.oninput=()=>calc(true,false);h.oninput=()=>calc(false,false);
 w.onchange=()=>calc(true,true);ratio.onchange=h.onchange=()=>calc(false,true);calc(false,true);
 $('sOK').onclick=()=>{remember();g.format=4 + +ratio.value;g.units=u;dlg.close();refresh();changed()}
}
function mirrorFrom(k){
 let r=project.rigs[k],v=project.rigs[pair(k)];
 Object.assign(v,{x:-r.x,y:r.y,length:r.length,number:r.number,rail:r.rail})
}
function mirrorSettings(objs,key,val){
 if(!project.stage.mirror||!['x','y','length','number','rail'].includes(key))return;
 let keys=groupKeys.filter(k=>objs.includes(project.rigs[k]));
 let done=new Set();
 for(let k of keys){
  if(done.has(k))continue;
  let v=project.rigs[k];
  if(key==='x'&&keys.includes(pair(k)))v.x=val;
  mirrorFrom(k);done.add(pair(k))
 }
}
$('mirror').onclick=()=>{
 const g=project.stage;remember();g.mirror=+!g.mirror;
 if(g.mirror)for(let a of ['lt','lf'])mirrorFrom(editSelection.includes(pair(a))&&!editSelection.includes(a)?pair(a):a);
 refresh();changed();toast(g.mirror?'左右轨道沿竖直中轴联动':'已解除联动，可独立移动')
};
$('magnet').onclick=()=>{remember();let g=project.stage;g.magnet=+!g.magnet;refresh();changed();toast(g.magnet?'吸附已开启，拖动时按 Ctrl 暂停':'吸附已关闭')};
function railPoints(k,n){
 let g=project.stage,r=project.rigs[k],top=k.endsWith('t'),sign=k.startsWith('l')?-1:1,pts=[],arc=0;
 const rail=r.rail<0?g.rail:r.rail;
 const [a,b]=top?[.342,.766]:[.287,.807];
 for(let i=0;i<=256;i++){
  let u=i/256,v=(a+b)*.5+(b-a)*(u-.5)*r.length/100;
  let y=top?-.462+.032*(1-v):.37-.107*v*v;
  if(rail===1)y=top?-.426:.34;
  if(rail===2)y=(top?-1:1)*(.37+.071*u);
  if(rail===3)y=(top?-1:1)*(.423-.084*Math.sin(Math.PI*u));
  let px=(960+sign*1080*v+r.x)*sx(),py=540+1080*y+r.y;
  if(i)arc+=Math.hypot(px-pts[i-1].x,py-pts[i-1].y);
  pts.push({x:px,y:py,arc})
 }
 let p=[],j=1;
 for(let i=0;i<n;i++){
  let d=(n===1?.5:i/(n-1))*arc;
  while(j<256&&pts[j].arc<d)j++;
  let a=pts[j-1],b=pts[j],u=(d-a.arc)/(b.arc-a.arc);
  p.push({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u})
 }
 return p
}
function railExtras(box,keys){
 let line=node(box,'line railCount','<button class="sub">− 减灯</button><b></b><button class="sub">＋ 加灯</button>');
 const n=k=>project.rigs[k].number||project.config[k.endsWith('t')?'heads':'beams'];
 line.children[1].textContent=[...new Set(keys.map(n))].join(' / ')+' 盏';
 function modifyCount(step){
  remember();const done=new Set();
  for(let k of keys){
   if(done.has(k))continue;let r=project.rigs[k];
   let m=clamp(n(k)+step,1,8);r.number=m;
   if(project.stage.mirror){mirrorFrom(k);done.add(pair(k))}
  }
  syncPanel();changed()
 }
 line.firstChild.onclick=()=>modifyCount(-1);line.lastChild.onclick=()=>modifyCount(1);
 line.lastChild.disabled=keys.every(k=>n(k)>=8);line.firstChild.disabled=keys.every(k=>n(k)<=1)
}
function moveLayout(q,dx,dy,scale,ctrl){
 const g=project.stage,old=q.old.p,on=g.magnet&&!ctrl;
 q.guides=[];
 const snap=(v,targets,axis,coord)=>{if(on)for(const a of targets)if(Math.abs(a-v)*scale*(axis==='x'?sx():1)<=8){q.guides.push([axis,coord(a)]);return a}return v};
 const done=new Set();
 for(let k of [q.grab,...editSelection]){
  if(!k||done.has(k))continue;done.add(k);
  const X=Math.round(dx/sx());
  if(k==='moon'){
   g.mx=snap(clamp(old.stage.mx+X,0,1920),[960],'x',x=>x*sx());
   g.my=snap(clamp(old.stage.my+dy,0,1080),[540,405],'y',y=>y)
  }else if(isGroup(k)){
   const r=project.rigs[k],other=old.rigs[pair(k)],b=old.rigs[k],top=k.endsWith('t'),sign=k.startsWith('l')?-1:1;
   const zero=railPoints(k,1)[0].y-r.y;
   r.x=snap(clamp(b.x+X,-760,760),[...(!g.mirror?[-other.x]:[]),0],'x',()=>960*sx());
   r.y=snap(clamp(b.y+dy,-960,960),[...(!g.mirror?[other.y]:[]),0],'y',a=>a+zero);
   if(g.mirror){mirrorFrom(k);done.add(pair(k));q.guides.push(['x',960*sx()])}
  }else if(k==='paper'){
   g.paperY=clamp(old.stage.paperY+dy,730,980)
  }else if(k==='cold'||k==='fire'){
   g[k+'X']=snap(clamp(old.stage[k+'X']+X,-700,700),[0],'x',()=>960*sx());
   g[k+'Y']=clamp(old.stage[k+'Y']+dy,k==='fire'?-450:-800,k==='fire'?600:120)
  }
 }
}
function guides(c,s){
 if(!handleDrag||!handleDrag.moved||handleDrag.mode!=='move')return;
 c.save();c.lineWidth=1/s;c.strokeStyle='#4bf1d9';c.setLineDash([6/s,4/s]);
 for(let [axis,v] of handleDrag.guides||[]){
  c.beginPath();c.moveTo(axis==='x'?v:0,axis==='x'?0:v);c.lineTo(axis==='x'?v:1920*sx(),axis==='x'?1080:v);c.stroke()
 }
 c.restore()
}
function colorField(parent,label,key,flag){
 let g=project.stage,el=node(parent,'line colorLine','<label>'+label+'</label><input type="color" aria-label="'+label+'"><input type="text" maxlength="7" aria-label="'+label+'色值">');
 let [,picker,hex]=el.children;hex.value=picker.value=g[key];let old;
 function set(v){if(!old)old=snapshot();g[key]=v;if(flag)g[flag]=1;hex.value=picker.value=v;changed()}
 function done(){if(old)remember(old);old=null;syncPanel()}
 picker.oninput=()=>set(picker.value);picker.onchange=done;
 hex.onchange=()=>{if(/^#[a-fA-F0-9]{6}$/.test(hex.value))set(hex.value);else toast('请输入 #RRGGBB 格式色值');done()}
}
function paperRail(g){
 return Array.from({length:g.paperCount},(_,i)=>({
  x:1920*sx()*(.5+(g.paperCount===1?0:i/(g.paperCount-1)-.5)*g.paperWidth/100),y:g.paperY
 }))
}
function paperTools(g,box){
 const [r,choice]=fields(box,[g]);
 const buttons=node(box,'line','<button id="addPaper" class="primary">＋ 添加纸花</button><button class="sub">定位片段</button>');
 buttons.firstChild.onclick=()=>{if(!g.paper)toast('纸花已隐藏，请打开左侧眼睛');insertPart('paper',cursor())};
 buttons.lastChild.onclick=()=>{
  const list=project.parts.filter(e=>e.kind==='paper').sort((a,b)=>a.at-b.at);
  const e=list.find(v=>v.at>t+.02)||list[0];if(!e)return toast('尚未添加纸花');
  selectIds([e.id]);pause();seek(Math.min(D,e.at+.55),true)
 };
 const active=chosenItems().filter(e=>e.kind==='paper'&&!e.crop);
 if(active.length){
  const line=node(box,'line','<label>所选喷射</label><input aria-label="所选喷射时长" type="number" min=".1" max="3600" step=".1"><span class="unit">秒</span>');
  const input=line.children[1];if(active.every(e=>e.dur===active[0].dur))input.value=active[0].dur;
  input.onchange=()=>{remember();input.value=round(clamp(+input.value,.1,3600));for(const e of active)e.dur=+input.value;changed()}
 }
 r('新段喷射','paperSec',.1,30,'秒',.1);
 choice('纸花样式','paperShape',[[0,'小长方形'],[1,'圆形']]);
 choice('同时颜色','paperColors',[1,2,3,4,5,6].map(n=>[n,n+' 色']));
 const colors=node(box,'paperPalette','');
 for(let i=1;i<=g.paperColors;i++){
  const key='paperC'+i,el=document.createElement('input');
  el.type='color';el.setAttribute('aria-label','纸花颜色 '+i);el.value=g[key];colors.append(el);
  let old;el.oninput=()=>{old??=snapshot();g[key]=el.value;changed()};
  el.onchange=()=>{remember(old||snapshot());old=null;g[key]=el.value;changed()}
 }
 r('扇形半径','paperRadius',100,1100,'px');r('扇形角度','paperAngle',10,140,'°');
 r('纸花密度','paperDensity',5,100,'%');r('亮度','paper',0,150,'%');
 node(box,'phead','<b>前沿直轨</b><span class="hint">居中 · 等距</span>');
 r('喷射点数','paperCount',1,8,'个');r('轨道宽度','paperWidth',30,96,'%');r('纵向位置','paperY',730,980,'px');
 node(box,'hint','新段喷射只影响新增片段，选中已有片段可改喷射秒数。停喷后自然飘落 3 秒。轨道、配色和样式作用于整条纸花轨。')
}
function componentTools(k,g,box,r,h){
 if(k==='paper')return paperTools(g,box);
 if(k==='crowd'){
  node(box,'line','<button class="sub" id="addHue">＋ 变色点</button><button class="sub" id="txt">TXT 编程</button>');
  $('addHue').onclick=()=>insertPart('stick',cursor());$('txt').onclick=programColors;
  colorField(box,'主色','colorA','stickCustom');colorField(box,'副色','colorB','stickCustom');h('使用自选基础配色','stickCustom');
  r('副色占比','mix',0,100,'%');r('亮度','crowd',0,150,'%');r('挥动幅度','swing',0,150,'%');r('发光段长度','stick',40,150,'%');
  node(box,'hint','变色点会覆盖基础配色并保持到下一点。双击最下方轨道也可以添加。')
 }else{
  let fire=k==='fire',nm=partLabels[k];
  let line=node(box,'line','<button class="primary">＋ 添加'+nm+'</button><button class="sub">定位片段</button>');
  line.firstChild.onclick=()=>insertPart(k,cursor());
  line.lastChild.onclick=()=>{let a=project.parts.filter(x=>x.kind===k).sort((a,b)=>a.at-b.at);if(!a.length)return toast('还没有'+nm+'片段');let e=a.find(x=>x.at>t+.02)||a[0];selectIds([e.id]);pause();seek(Math.min(D,e.at+.48),true)};
  r('亮度',k,0,150,'%');r('粒子密度',k+'Density',5,100,'%');
  if(fire)r('绽放大小','fireZoom',20,220,'%');
  else{r('喷射高度','coldHeight',15,200,'%');r('扩散宽度','coldSpread',10,240,'%')}
  r('水平偏移',k+'X',-700,700,'px');r('垂直偏移',k+'Y',fire?-450:-800,fire?600:120,'px');
  colorField(box,'焰火颜色',k+'Color',k+'Tint');h('使用自选颜色',k+'Tint');
  node(box,'hint','可在时间轴单独安排多段'+nm+'。选择片段后设置时长与强度。')
 }
}
const chosenItems=()=>allItems().filter(e=>batchIds.has(e.id));
function statusCount(){
 let n=batchIds.size;
 $('total').textContent=project.events.length+' 灯点 · '+project.parts.length+' 组件事件'+(n?'　已选 '+n+' 项':'');
 $('batch').disabled=!n;updateTools()
}
function deltaFor(orig,d){
 const left=Math.min(...orig.map(([e,at])=>at+Math.min(0,span(e)[0]-e.at)));
 const right=Math.max(...orig.map(([e,at])=>at+Math.max(.015,span(e)[1]-e.at)));
 return round(clamp(d,-Math.max(0,left),Math.max(0,D-right)))
}
function commitBatch(fn){
 remember();fn();selectIds([...batchIds]);changed()
}
function shiftBatch(d){
 let a=chosenItems().map(e=>[e,e.at]);if(!a.length)return;
 const delta=deltaFor(a,d);
 commitBatch(()=>{for(let [e,at] of a)e.at=round(at+delta)});
 pause();seek(Math.min(...a.map(q=>q[0].at)))
}
function removeBatch(){
 if(!batchIds.size)return;
 commitBatch(()=>{
  for(let key of ['events','parts'])project[key]=project[key].filter(e=>!batchIds.has(e.id));
  batchIds.clear()
 })
}
function cloneBatch(here=false){pasteItems(cursor(),chosenItems(),!here)}
function selectIds(ids){
 batchIds=new Set(ids);let arr=chosenItems().filter(v=>!locked(v));batchIds=new Set(arr.map(e=>e.id));
 let e=arr[0];
 if(arr.length===1&&!e.kind)return pick(e.id,false);
 sel=0;tabs(false);refresh();
 if(!arr.length)return;
 let target=$('multi');target.hidden=false;$('inspector').hidden=true;target.replaceChildren();
 let name=arr.length>1?'已选 '+arr.length+' 项':partLabels[e.kind]+(e.kind==='stick'?'变色点':'片段');
 node(target,'phead','<b>'+name+'</b><button class="sub push">取消选择</button>').lastChild.onclick=()=>selectIds([]);
 let first=Math.min(...arr.map(m=>m.at));
 let at=node(target,'line','<label>'+(arr.length>1?'整体移至':'起始时间')+'</label><input id="batchAt" aria-label="起始时间"><button class="sub">定位</button>');
 $('batchAt').value=time(first);
 $('batchAt').onchange=()=>{let v=parse($('batchAt').value);if(isFinite(v))shiftBatch(v-first);else $('batchAt').value=time(first)};
 at.lastChild.onclick=()=>{pause();seek(first,true)};
 let nudge=node(target,'line mini','<button>−100 ms</button><button>−1 帧</button><button>＋1 帧</button><button>＋100 ms</button>');
 [...nudge.children].forEach((b,i)=>b.onclick=()=>shiftBatch([-.1,-1/30,1/30,.1][i]));
 function number(label,key,max,min=0,step=1){
  let n=node(target,'line','<label>'+label+'</label><input aria-label="'+label+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'">').lastChild;
  if(arr.every(a=>a[key]===e[key]))n.value=e[key];else n.placeholder='不同值';
  n.onchange=()=>{if(n.value==='')return;let v=clamp(+n.value,min,max);commitBatch(()=>arr.forEach(a=>a[key]=step===1?Math.round(v):round(v)))}
 }
 if(arr.some(a=>a.crop))node(target,'line','<button class="sub">恢复完整片段</button>').firstChild.onclick=restoreSource;
 if(arr.every(a=>a.kind&&a.kind===e.kind&&!a.crop)){
  number(e.kind==='stick'?'渐变秒数':e.kind==='paper'?'喷射秒数':'持续秒数','dur',3600,e.kind==='stick'?0:.1,.001);
  if(e.kind==='stick'){
   let line=node(target,'line','<label>主色 / 副色</label><input aria-label="变色主色" type="color"><input aria-label="变色副色" type="color">');
   Array.from(line.querySelectorAll('input')).forEach((p,i)=>{let k=i?'b':'a';p.value=e[k];p.onchange=()=>commitBatch(()=>arr.forEach(v=>v[k]=p.value))})
  }
 }
 if(arr.every(a=>a.kind==='paper')){
  node(target,'hint','纸花轨道深色尾段为停喷后的 3 秒飘落。裁切后可恢复完整片段再改喷射时长。');
  node(target,'line','<button class="sub">纸花样式与喷射轨道</button>').firstChild.onclick=()=>choose(['paper'])
 }
 number('强度 %','power',100);
 let copy=node(target,'line','<button class="sub">复制到播放线</button><button class="sub">向后复制</button>');
 copy.firstChild.onclick=()=>cloneBatch(true);copy.lastChild.onclick=()=>cloneBatch();
 let muted=arr.every(a=>a.mute);
 let actions=node(target,'line','<button class="sub">'+(muted?'启用':'停用')+'所选</button><button class="sub warn">删除所选</button>');
 actions.firstChild.onclick=()=>commitBatch(()=>arr.forEach(v=>v.mute=!muted));actions.lastChild.onclick=removeBatch;
 node(target,'hint','拖动选区内任一事件，所有选中项等量移动。Shift 加选，Esc 取消选择。')
}
$('batch').onclick=()=>selectIds([...batchIds]);$('selectAll').onclick=()=>selectIds(allItems().map(e=>e.id));
function batchKeys(ev,k){
 let ctrl=ev.ctrlKey||ev.metaKey;
 if(ctrl&&k==='a')$('selectAll').click();
 else if(!batchIds.size)return false;
 else if(k==='escape')selectIds([]);
 else if(ctrl&&k==='d')cloneBatch();
 else if(k==='delete'||k==='backspace')removeBatch();
 else if(ev.shiftKey&&['arrowleft','arrowright'].includes(k))shiftBatch(k==='arrowleft'?-1/30:1/30);
 else return false;
 ev.preventDefault();return true
}
function insertPart(kind,at){
 if(locked({kind}))return toast('请先解锁该轨道');
 if(project.parts.length>=1800)return toast('组件事件已达上限');
 let g=project.stage,e={id:nextId(),kind,at:snapTime(at),dur:kind==='stick'?1:kind==='paper'?g.paperSec:kind==='fire'?6:3,power:100,mute:false,a:g.colorA,b:g.colorB};
 remember();project.parts.push(e);selectIds([e.id]);changed();if(!playing)seek(kind==='stick'?e.at:Math.min(D,e.at+.48))
}
const sampleText="// 五月天舞台控制台 · 荧光棒配色模板 · UTF-8\n// 列顺序为 时间(分:秒.毫秒)  主色  副色  渐变毫秒  亮度百分比\n// 两种颜色均为 #RRGGBB。渐变 0 表示瞬时切换，亮度 0–100。\n// 每行一个时间点，开始后持续到下一点。主副色相同可让全场统一颜色。\n// 可复制此文件编辑。在「荧光棒 → TXT 编程」打开，应用时仅替换荧光棒轨道。\n// 时间要在工程范围内，起点不能重复。副色占比在组件面板设置。\n00:00.000  #146CFF  #F4FAFF  0     80\n00:04.000  #60C8FF  #FFFFFF  1500  95\n00:08.000  #FFFFFF  #FFFFFF  250   100\n00:10.000  #214BFF  #D9F2FF  2000  85\n00:16.000  #146CFF  #F4FAFF  1200  100";
function parseColors(raw){
 let out=[],seen=new Set(),id=nextId();
 for(let [i,line] of raw.split(/\r?\n/).entries()){
  const mute=line.trim().startsWith('// 已停用 ');
  if(mute)line=line.trim().slice('// 已停用 '.length);
  line=line.split('//')[0].trim();if(!line)continue;
  let parts=line.split(/[\s,，]+/),[v,a,b,d,p]=parts,at=round(parse(v)),err=msg=>{throw Error('第 '+(i+1)+' 行 · '+msg)};
  if(parts.length!==5)err('需要时间、主色、副色、渐变毫秒和亮度五列');
  if(!isFinite(at)||at<0||at>=D||(/[:：]/.test(v)&&+v.split(/[:：]/)[1]>=60))err('请检查时间，必须在当前舞台时长内');
  if(seen.has(at)&&!mute)err('时间点重复');
  if(![a,b].every(c=>/^#[\da-f]{6}$/i.test(c)))err('颜色请使用 #RRGGBB');
  if(!/^\d+$/.test(d)||+d>3600000||!/^\d+$/.test(p)||+p>100)err('渐变为非负整数毫秒，亮度为 0–100 的整数');
  if(!mute)seen.add(at);out.push({id:id++,kind:'stick',at,a,b,dur:+d/1000,power:+p,mute})
 }
 if(!out.length)throw Error('请先填写至少一个变色点');
 if(project.parts.filter(e=>e.kind!=='stick').length+out.length>1800)throw Error('组件事件超过 1800 项');
 return out.sort((a,b)=>a.at-b.at)
}
function programColors(){
 if(locks.has(4+partTypes.indexOf('stick')))return toast('请先解锁荧光棒轨道');
 pause();
 dialog('荧光棒 · TXT 编程','<p>时间　主色　副色　渐变毫秒　亮度 %</p><div class="line"><button id="openTxt" class="sub">打开 TXT</button><input type="file" accept=".txt" id="fileTxt" hidden><button id="loadSample" class="sub">填入示例</button><button id="saveTxt" class="sub">下载文本</button></div><textarea id="txtCode" aria-label="荧光棒程序" spellcheck="false"></textarea><div id="txtInfo"></div><div class="line"><span class="hint">应用将替换荧光棒轨道，可撤销。</span><button id="applyTxt" class="primary push">应用变色点</button></div>');
 let box=$('txtCode'),info=$('txtInfo'),items=project.parts.filter(e=>e.kind==='stick').sort((a,b)=>a.at-b.at);
 box.oninput=()=>{try{let a=parseColors(box.value);info.textContent='校验通过 · '+a.length+' 个变色点';info.className='';$('applyTxt').disabled=false}catch(e){info.textContent=e.message;info.className='warn';$('applyTxt').disabled=true}};
 box.value=items.length?items.map(e=>(e.mute?'// 已停用 ':'')+[time(e.at),e.a,e.b,Math.round(e.dur*1000),e.power].join('  ')).join('\n'):sampleText;
 box.oninput();
 $('openTxt').onclick=()=>$('fileTxt').click();
 $('fileTxt').onchange=async ev=>{let file=ev.target.files[0];if(file){box.value=await file.text();box.oninput();ev.target.value=''}};
 $('loadSample').onclick=()=>{box.value=sampleText;box.oninput()};
 $('saveTxt').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+box.value],{type:'text/plain;charset=utf-8'}));a.download='荧光棒配色.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)};
 $('applyTxt').onclick=()=>{
  let points=parseColors(box.value);remember();project.parts=project.parts.filter(e=>e.kind!=='stick').concat(points);dlg.close();
  selectIds(points.map(v=>v.id));seek(points[0].at,true);changed();toast('已更新 '+points.length+' 个荧光棒变色点')
 }
}

