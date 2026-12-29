'use strict';
const $=id=>document.getElementById(id), $$=q=>Array.from(document.querySelectorAll(q));
const paths={paper:'M3 20l3-9 7 7-10 2ZM12 12l4-5m-7 2L8 3m7 12 6-2M17 3l3 2m-1 13 2 2',music:'M9 18V5L21 3V16M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0',move:'M12 2v20M2 12h20M9 5l3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',pick:'M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5M8 8h8v8H8z',moon:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M14.65 7.08H9.29L8.71 10.92H12.29A3 3 0 0 1 12.29 16.92H11.52A3.12 3.12 0 0 1 8.82 15.36',lights:'M4 4h8l2 4-5 5-5-2zM12 14l6 6m-3-10 6 3m-13 3 3 5',mountain:'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 8h.1',spark:'M12 1v7m0 8v7M1 12h7m8 0h7M4 4l5 5m6 6 5 5M4 20l5-5m6-6 5-5',crowd:'M3 20l4-12 3 1-4 12zM15 18l4-14 3 1-4 14zM10 18l3-13',undo:'M9 6L3 12l6 6M4 12h11q6 0 6 7',redo:'M15 6l6 6-6 6M20 12H9q-6 0-6 7',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14M12 17h.01',folder:'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z',export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',big:'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6',prev:'M5 5v14M19 5 8 12l11 7Z',next:'M19 5v14M5 5l11 7-11 7Z',play:'M6 4 20 12 6 20Z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',loop:'M18 3l3 3-3 3M21 6H6Q3 6 3 9v3m3 9-3-3 3-3M3 18h15q3 0 3-3v-3',sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14',muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',eye:'M2 12q10-16 20 0-10 16-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',off:'M3 3l18 18M3 9l-1 3q8 12 16 4M7 6q8-4 15 6l-2 3',copy:'M8 8h12v13H8zM4 16H3V3h12v2',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',fit:'M3 4v16M21 4v16M6 12h12M9 9l-3 3 3 3m6-6 3 3-3 3',close:'M5 5l14 14M5 19 19 5'};
const ic=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
$$('[data-ic]').forEach(el=>el.insertAdjacentHTML('afterbegin',ic(el.dataset.ic)));
let noticeTimer;
function toast(text){$('toast').hidden=false;$('toast').textContent=text;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('toast').hidden=true,2600)}
window.addEventListener('unhandledrejection',ev=>toast(ev.reason.message||'操作未完成'));
let D=180;const fps=30, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),round=v=>Math.round(v*1000)/1000,dup=v=>structuredClone(v);
function time(t,full=true){
 const m=Math.round(Math.max(0,t)*1000);
 return String(Math.floor(m/60000)).padStart(2,'0')+':'+String(Math.floor(m/1000)%60).padStart(2,'0')+(full?'.'+String(m%1000).padStart(3,'0'):'')
}
function parse(x){let a=x.trim().replace('：',':').split(':');if(!a.every(v=>/^\d+(\.\d+)?$/.test(v))||a.length>2)return NaN;return a.length===1?+a[0]:+a[0]*60+ +a[1]}
const webMode=!!window.stageWeb;
async function api(name,data){
 if(webMode)return stageWeb.api(name,data);
 let res=await fetch('api/'+name,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 let result=await res.json();if(!res.ok)throw Error(result.error);return result
}
let project,original,sel=0,undo=[],redo=[],dirty=0,rev=0,timer,saveChain=Promise.resolve(),t=12,loop=false,until=null,preset,zoom=12,start=6,wave,view,drag,playing=false,job={},polling,stageLive=false;
const selected=()=>project.events.find(e=>e.id===sel),ordered=()=>project.events.slice().sort((a,b)=>a.at-b.at),cursor=()=>playing?Math.min(D,song.currentTime):t;
const newPreset=()=>({bank:15,type:'flash',rise:60,hold:20,fade:250,power:100,count:4,interval:385,mute:false});
preset=newPreset();
function snapshot(){let p=dup(project);p.pos=round(cursor());return {p,s:sel,ids:[...batchIds]}}
function remember(s=snapshot()){
 undo.push(s);if(undo.length>85)undo.shift();redo.length=0;historyButtons()
}
function historyButtons(){$('undo').disabled=!undo.length;$('redo').disabled=!redo.length}
function restore(a,b){
 if(!a.length)return;
 b.push(snapshot());const snap=a.pop();pause();
 const switched=project.song!==snap.p.song||project.duration!==snap.p.duration;
 project=snap.p;if(switched)resetEditSession();
 historyButtons();syncSong();selectIds(snap.ids||[snap.s]);seek(project.pos);changed()
}
function autosave(){
 const n=++dirty;$('saved').textContent='保存中…';clearTimeout(timer);
 timer=setTimeout(()=>{
  saveChain=saveChain.catch(()=>{}).then(async()=>{
   if(n!==dirty)return;
   const stable=batchDrag?.old?.p||handleDrag?.old?.p||drag?.old?.p||project;
   await api('save',{show:stable});if(n===dirty){$('saved').textContent='✓ 已自动保存';dirty=0}
  }).catch(e=>{$('saved').textContent='未保存';toast(e.message)})
 },320)
}
function changed(){statusCount();handles();rev++;project.pos=round(cursor());autosave();draw();frame()}
window.addEventListener('pagehide',()=>{if(project){const state=batchDrag?.old?.p||handleDrag?.old?.p||drag?.old?.p||project;state.pos=round(cursor());if(webMode)return stageWeb.flush(state);navigator.sendBeacon('api/save',new Blob([JSON.stringify({show:state})],{type:'application/json'}))}});
let ws,pending=false,prevFrame=-1,prevRev=-1,sentAt=0,lag=.022;
function connect(){
 if(webMode)return stageWeb.connect();
 const url=new URL('live',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
 ws=new WebSocket(url);ws.binaryType='blob';
 ws.onopen=()=>{stageLive=true;pending=false;prevFrame=prevRev=-1;frame()};
 ws.onmessage=async ev=>{
  if(typeof ev.data==='string'){$('status').hidden=false;$('status').textContent='预览错误 · '+JSON.parse(ev.data).error;pending=false;return}
  try{
   const bmp=await createImageBitmap(ev.data);
   let delay=(performance.now()-sentAt)/1000;
   lag=.87*lag+.13*Math.min(.09,delay);
   if(prevRev===rev&&Math.abs(prevFrame/30-cursor())<.30){
    if($('live').width!==bmp.width)$('live').width=bmp.width;$('live').getContext('2d').drawImage(bmp,0,0);$('status').hidden=true
   }
   bmp.close()
  }finally{pending=false;frame()}
 };
 ws.onclose=()=>{stageLive=false;pending=false;$('status').hidden=false;$('status').textContent='正在重新连接舞台…';setTimeout(connect,1300)}
}
function frame(){
 if(webMode)return stageWeb.frame();
 if(!stageLive||pending||!project||ws.readyState!==1)return;
 const f=clamp(Math.round(30*(cursor()+(playing?lag*song.playbackRate:0))),0,Math.ceil(D*30)-1);
 if(prevFrame===f&&prevRev===rev)return;
 const obj={frame:f};if(prevRev!==rev)obj.show=project;
 prevRev=rev;prevFrame=f;pending=true;sentAt=performance.now();ws.send(JSON.stringify(obj))
}
const media=$('song');let song=media;
function updatePlay(){handles(); $('play').innerHTML=ic(playing?'pause':'play');$('play').setAttribute('aria-label',playing?'暂停':'播放')}
function clock(){if(document.activeElement!==$('clock'))$('clock').value=time(t)}
function seek(v,center=false){
 if(!Number.isFinite(v)){toast('时间格式可用 01:30.000 或 90');return}
 t=clamp(v,0,D);song.currentTime=t;
 if(center||t<=start+.015*zoom||t>=start+.98*zoom)start=clamp(t-zoom*.45,0,D-zoom);
 clock();frame();draw()
}
function pause(){t=cursor();song.pause();playing=false;until=null;updatePlay();clock();frame();draw()}
async function play(){
 if(t>=D-.02)seek(0);
 if(loop&&(t>=project.loop[1]||t<project.loop[0]))seek(project.loop[0]);
 song.currentTime=t;
 try{await song.play();playing=true;updatePlay()}catch(e){toast('请检查系统音频输出，然后再播放')}
}
function toggle(){if(playing)pause();else play()}
function tick(){
 if(playing){
  t=cursor();if(song!==media&&t>=D){media.onended();requestAnimationFrame(tick);return}
  if(until!==null&&t>=until){let u=until;pause();seek(u)}
  else if(loop&&t>=project.loop[1]-.003){seek(project.loop[0])}
  if(t>start+zoom*.935&&start<D-zoom)start=clamp(t-zoom*.22,0,D-zoom);
  clock();frame();draw()
 }
 requestAnimationFrame(tick)
}
media.onended=()=>{if(loop){seek(project.loop[0]);play()}else pause()};
song.volume=.6;
function range(el){el.style.setProperty('--fill',((+el.value- +el.min)/(+el.max- +el.min))*100+'%')}
function looping(v){loop=v;until=null;['loopNow','repeat'].forEach(id=>$(id).classList.toggle('on',v));draw()}
function bounds(i,v){
 if(!Number.isFinite(v))return refresh();
 remember();
 const p=project.loop;v=round(clamp(v,i?.1:0,i?D:D-.1));if(i&&v<p[0]+.1)p[0]=round(Math.max(0,v-6));if(!i&&v>p[1]-.1)p[1]=round(Math.min(D,v+6));p[i]=v;
 refresh();changed()
}
function step(n){pause();seek((Math.round(t*30)+n)/30)}
$('play').onclick=$('live').onclick=toggle;$('before').onclick=()=>step(-1);$('after').onclick=()=>step(1);
$('big').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('monitor').requestFullscreen();
$('repeat').onclick=()=>looping(!loop);$('loopNow').onclick=()=>{pause();looping(true);seek(project.loop[0]);play()};
$('vol').oninput=()=>{song.muted=false;song.volume=$('vol').value/100;$('volume').innerHTML=ic(song.volume?'sound':'muted');range($('vol'))};range($('vol'));
$('volume').onclick=()=>{song.muted=!song.muted;$('volume').innerHTML=ic(song.muted?'muted':'sound')};
$('speed').onchange=()=>{song.playbackRate=+$('speed').value;$('speed').blur()};
$('clock').onchange=()=>{const at=parse($('clock').value);pause();seek(at,true);$('clock').value=time(t)};
$('undo').onclick=()=>restore(undo,redo);$('redo').onclick=()=>restore(redo,undo);
for(const [i,k] of ['a','b'].entries()){
 $(k).onchange=()=>bounds(i,parse($(k).value));$('set'+k.toUpperCase()).onclick=()=>bounds(i,cursor())
}
function jumpList(){
 $('jumps').replaceChildren();
 for(const s of [0,.25,.5,.75,.95].map(n=>round(n*D))){
 let b=document.createElement('button');b.textContent=time(s,D<5);b.title='定位到 '+time(s,false);
 b.onclick=()=>{pause();batchIds.clear();if(!$('multi').hidden)tabs(false);looping(false);
   project.loop=[Math.max(0,s-2),Math.min(D,s+4)];
   sel=ordered().find(e=>!locked(e)&&Math.abs(e.at-s)<.125)?.id||0;
   refresh();seek(s,true);project.pos=s;autosave()
 };$('jumps').appendChild(b)
}
}
function tabs(global){
 $('multi').hidden=true;
 $('componentTab').classList.remove('selected');$('panel').hidden=true;
 $('globals').hidden=!global;$('inspector').hidden=global;
 $('editTab').classList.toggle('selected',!global);$('globalTab').classList.toggle('selected',global);
 document.querySelector('.scroll').scrollTop=0
}
$('editTab').onclick=()=>batchIds.size?selectIds([...batchIds]):tabs(false);$('globalTab').onclick=()=>tabs(true);
function refresh(){
 if(sel&&selected())batchIds=new Set([sel]);
 syncPanel();
 let e=selected(),a=e||preset;
 for(let k of ['timing','eventtitle'])$(k).hidden=!e;
 $('empty').hidden=!!e;
 const cropped=!!e?.crop;
 for(const k of ['effect','rise','hold','fade','interval','count','halfBeat'])$(k).disabled=cropped;
 document.querySelector('label[for="at"]').textContent=cropped?'片段起点':'亮起时间';
 $('untrim').hidden=!cropped;
 if(e){
  $('number').textContent=(e.mute?'停用 · ':'')+String(ordered().findIndex(r=>r.id===e.id)+1).padStart(2,'0')+' / '+project.events.length;
  $('at').value=time(e.at);$('muteCue').innerHTML=ic(e.mute?'off':'eye');$('muteCue').classList.toggle('on',e.mute)
 }
 $('effect').value=a.type;$('reps').hidden=!['repeat','chase'].includes(a.type);
 $('try').disabled=!e;$('hint').textContent=e&&a.type==='fan'?'按 F 新增单闪':'按 F 使用当前参数打灯';
 for(let b of $$('#banks button')){b.disabled=a.type==='fan';b.classList.toggle('on',!!(a.bank&b.dataset.b))}
 $('all').classList.toggle('on',a.bank===15);
 for(const id of ['rise','hold','fade','count','interval','power'])$(id).value=a[id];
 $('powerOut').textContent=a.power+'%';range($('power'));
 $('a').value=time(project.loop[0]);$('b').value=time(project.loop[1]);
 statusCount();
 for(const key in project.config){
  let keyid=key==='speed'?'speedLamp':key;let el=$(keyid);if(key==='duck')el.checked=!!project.config[key];
  else{el.value=project.config[key];if(el.type==='range'){range(el);$(keyid+'Out').textContent=el.value+el.dataset.unit}}
 }
 draw()
}
function pick(id,jump=true){
 if(locked(project.events.find(e=>e.id===id)))return toast('该灯点涉及已锁定轨道');
 batchIds=new Set([id]);
 sel=id;tabs(false);refresh();
 if(jump&&selected()){pause();seek(selected().at)}
}
function add(at=cursor(),bank=null,template=null){
 if(project.events.length>=1800)return toast('灯点已达到上限');
 let e=dup(template||selected()||preset);if(!template)delete e.crop;
 if(!template&&e.type==='fan'&&selected())e=newPreset();if(bank&&e.type==='fan')e.type='flash';
 e.at=round(clamp(at,0,D-.015));e.id=nextId();e.mute=false;
 if(bank)e.bank=bank;
 if(!bank&&!template&&useGroupSelection&&e.type!=='fan'&&editSelection.some(k=>groupKeys.includes(k)))e.bank=chosenMask();
 if(!template)e.at=snapTime(e.at);
 if(locked(e))return toast('请先解锁打灯涉及的轨道');
 remember();project.events.push(e);pick(e.id,false);if(!playing)seek(e.at);
 changed()
}
function modify(p,follow=false){
 let e=selected();if(e&&locked({...e,...p}))return toast('请先解锁目标轨道');if(e)remember();
 Object.assign(e||preset,p);
 if(e){
  if(follow){pause();seek(e.at)}
  changed()
 }refresh()
}
function shift(n){if(selected())modify({at:round(clamp(selected().at+n/30,0,D-.015))},true)}
$('at').onchange=()=>{let v=parse($('at').value);if(Number.isFinite(v))modify({at:round(clamp(v,0,D-.015))},true);else refresh()};
$('align').onclick=()=>modify({at:round(cursor())},true);
$('less').onclick=()=>shift(-1);$('more').onclick=()=>shift(1);
$('effect').onchange=()=>{
 let type=$('effect').value;
 let p={type};
 if(type==='fan')Object.assign(p,{bank:15,rise:100,hold:280,fade:630});
 else if(type==='repeat'||type==='chase')Object.assign(p,{rise:45,hold:15,fade:205,count:4,interval:Math.max(180,Math.round(30000/project.stage.bpm))});
 else if(type==='dark')Object.assign(p,{rise:180,hold:450,fade:320});
 else Object.assign(p,{rise:60,hold:20,fade:250});
 modify(p);$('effect').blur()
};
for(let b of $$('#banks button'))b.onclick=()=>{let v=(selected()||preset).bank^(+b.dataset.b);if(v){useGroupSelection=false;modify({bank:v})}};
$('all').onclick=()=>{useGroupSelection=false;modify({bank:15})};
for(const k of ['rise','hold','fade','interval','count']){
 const el=$(k);el.onchange=()=>modify({[k]:clamp(Math.round(+el.value),+el.min,+el.max)})
}
$('halfBeat').onclick=()=>modify({interval:Math.max(180,Math.round(30000/project.stage.bpm))});
$('tap').onclick=()=>add();
$('newMode').onclick=()=>{batchIds.clear();preset=newPreset();sel=0;refresh()};
$('clone').onclick=()=>{let a=selected();if(a)add(Math.abs(cursor()-a.at)<.02?a.at+.385:cursor(),null,a)};
$('muteCue').onclick=()=>modify({mute:!selected().mute});
$('delete').onclick=()=>removeBatch();
function adjacent(n){
 const a=ordered().filter(e=>!locked(e));if(!a.length)return;
 let i=a.findIndex(x=>x.id===sel);
 if(i<0){i=a.findIndex(x=>x.at>=cursor());if(i<0)i=a.length;if(n>0)i--}
 pick(a[clamp(i+n,0,a.length-1)].id)
}
$('backcue').onclick=()=>adjacent(-1);$('nextcue').onclick=()=>adjacent(1);
function duration(e){return ((['repeat','chase'].includes(e.type)?e.count-1:0)*e.interval+e.hold+e.fade)/1000}
$('try').onclick=()=>{let e=selected();if(!e)return;pause();looping(false);seek(Math.max(0,showStart(e)-.96),true);until=Math.min(D,showEnd(e)+.86);play()};
function slider(k,fn){
 let el=$(k),begin;
 el.oninput=()=>{if(!begin)begin=snapshot();range(el);$(k+'Out').textContent=el.value+(el.dataset.unit||'%');fn(+el.value);changed()};
 el.onchange=()=>{if(begin)remember(begin);begin=null;el.blur()}
}
slider('power',v=>(selected()||preset).power=v);
for(const [k,label,mn,mx,unit] of [['base','常亮底光',0,180,'%'],['master','闪光强度',0,160,'%'],['beams','每侧下灯',0,8,' 盏'],['heads','每侧上灯',0,8,' 盏'],['width','光束宽度',30,180,'%'],['spread','展开角度',0,180,'%'],['speedLamp','原版扫速',0,180,'%']]){
 let el=document.createElement('div');el.className='line';
 el.innerHTML='<label for="'+k+'">'+label+'</label><input type="range" id="'+k+'" min="'+mn+'" max="'+mx+'" data-unit="'+unit+'"><output id="'+k+'Out"></output>';
 $('sliders').appendChild(el);slider(k,v=>project.config[k==='speedLamp'?'speed':k]=v)
}
function config(p){remember();Object.assign(project.config,p);refresh();changed()}
$('duck').onchange=()=>config({duck:+$('duck').checked});$('tint').onchange=()=>config({tint:+$('tint').value});
$('pure').onclick=()=>config({base:0,duck:0});$('normal').onclick=()=>config(original.config);
const board=$('timelineCanvas'),cx=board.getContext('2d'),lanes=[4,8,1,2],tones=['#70b5ff','#9695ff','#30cace','#5ed8a8','#ff9b77','#ffd575','#fb8fc6','#6bd3ff'],names=['左上','右上','左下','右下','烟花','冷焰火','纸花','荧光棒'];
// Cache both peak strips while the time window is still. Scrubbing and
// playback should not scan an entire long song on every pointer event.
const strips=[{},{}];
function peakStrip(s,len,width){
 const strip=strips[len===D?0:1];
 if(strip.src===wave&&strip.at===s&&strip.len===len&&strip.w===width)return strip.peaks;
 const peaks=new Uint8Array(Math.ceil(width)),step=len*100/width;
 for(let j=0;j<width;j++){
  const a=Math.floor(s*100+j*step),b=Math.min(wave.length,Math.ceil(s*100+(j+1)*step));
  for(let k=a;k<b;k++)if(wave[k]>peaks[j])peaks[j]=wave[k]
 }
 Object.assign(strip,{src:wave,at:s,len,w:width,peaks});
 return peaks
}
function draw(){
 if(!project)return;
 updateScrollbar();
 let w=board.clientWidth,h=board.clientHeight,dpr=devicePixelRatio||1;
 if(!w||!h)return;
 if(board.width!==Math.round(w*dpr)||board.height!==Math.round(h*dpr)){board.width=Math.round(w*dpr);board.height=Math.round(h*dpr)}
 cx.setTransform(dpr,0,0,dpr,0,0);cx.clearRect(0,0,w,h);
 const left=100,ww=w-left-12,x=v=>left+(v-start)*ww/zoom,xx=v=>left+v*ww/D;
 const ov=18,ruler=ov+25,wh=Math.max(19,Math.round((h-ruler)*.18)),row0=ruler+wh,rh=(h-row0)/names.length;
 view={left,ww,x,xx,h,ov,ruler,row0,rh,items:[]};
 const box=(x,y,w,h,c)=>{cx.fillStyle=c;cx.fillRect(x,y,w,h)};
 function txt(v,x,y,c='#90a2bc',font='12px Consolas',align='left'){
  cx.textBaseline='middle';cx.fillStyle=c;cx.textAlign=align;cx.font=font;cx.fillText(v,x,y)
 }
 function path(points,color){
  cx.beginPath();for(const [x,y] of points)cx.lineTo(x,y);cx.closePath();cx.fillStyle=color;cx.fill()
 }
 function sound(s,len,y,ht,clr){
  if(!wave)return;
  const peaks=peakStrip(s,len,ww);
  cx.fillStyle=clr;
  for(let j=0;j<ww;j++){
   const amp=Math.max(.65,peaks[j]/255*ht*.48);cx.fillRect(left+j,y+ht*.5-amp,1,amp*2)
  }
 }
 box(0,0,w,ov,'#121d2ca0');
 box(left,ov,ww,ruler-ov,'#121a26');box(left,ruler,ww,wh,'#111c2c');
 const row=i=>row0+i*rh;
 for(let i=0;i<names.length;i++)box(0,row(i),w,rh-1,i%2?'#101723':'#121c2a');
 txt('全曲',19,ov*.5,'#8ea4bb','12px Microsoft YaHei');txt('音频',19,ruler+wh/2,'#a8bada','12px Microsoft YaHei');
 for(let i=0;i<names.length;i++){
  box(10,row(i)+rh*.5-3,4,6,tones[i]);txt(names[i],21,row(i)+rh*.5,tones[i],'12px Microsoft YaHei');drawLock(i,row(i)+rh*.5)
 }
 box(left-1,0,1,h,'#283345');sound(0,D,2,ov-4,'#435a78');
 let win=xx(start);box(win,1,ww*zoom/D,ov-2,'#4786ff4d');cx.strokeStyle='#659af4';cx.strokeRect(win,1.5,ww*zoom/D,ov-3);
 box(xx(t)-.5,0,1.5,ov,'#ffae7c');
 cx.save();cx.beginPath();cx.rect(left,ov,ww,h-ov);cx.clip();
 let inc=[.05,.1,.2,.25,.5,1,2,5,10,15,30,60,120,180,300,600].find(s=>s*ww/zoom>=81)||600;
 for(let i=Math.floor(start/inc)*inc;i<start+zoom;i+=inc){
  let l=x(i);box(l,ov,1,h-ov,'#25334a');txt(time(i,inc<1),l+5,ov+11);
  for(let j=1;j<4;j++)box(l+inc*j*.25*ww/zoom,ruler-4,1,4,'#415474')
 }
 const period=60/project.stage.bpm,offset=project.stage.offset/1000;
 if(period*ww/zoom>12){
  for(let j=Math.floor((start-offset)/period);j*period+offset<start+zoom;j++){
   const x0=x(j*period+offset);
   box(x0,ruler,1,h-ruler,j%4?'#b3caff22':'#a4dfff4a')
  }
 }
 const [a,b]=project.loop;
 box(x(a),ruler,x(b)-x(a),h-ruler,loop?'#24d1cb14':'#1ba2bd08');
 box(x(a),ruler-2,x(b)-x(a),2,loop?'#46ddd2':'#2e797a');
 sound(start,zoom,ruler+3,wh-6,'#598bc7');
 for(let [i,p] of project.loop.entries()){
  let v=x(p);box(v,ruler-1,1,h-ruler,loop?'#65ede6':'#408e93');
  box(v-7,ruler,14,14,loop?'#57ddd2':'#317e88');txt(i?'B':'A',v,ruler+8,'#0c202d','bold 11px Consolas','center')
 }
 drawClips({row,rh,x,box,txt,left,ww,path});
 let px=x(t);
 box(px-.8,ov,1.6,h-ov,'#ffa369');path([[px-6,ov],[px+6,ov],[px+6,ov+8],[px,ov+14],[px-6,ov+8]],'#ffa369');
 drawGuide({box,txt,x});cx.restore();updateTools();$('zoom').textContent=zoom===D?'全曲':(Math.round(zoom*10)/10)+'s'
}
function zoomTo(v,center=t){
 let pos=(center-start)/zoom;
 if(pos<0||pos>1)pos=.45;
 zoom=clamp(v,Math.min(.75,D),D);start=clamp(center-zoom*pos,0,D-zoom);draw()
}
$('plus').onclick=()=>zoomTo(zoom/2);$('minus').onclick=()=>zoomTo(zoom*2);
$('fit').onclick=()=>zoomTo(zoom===D?12:D);
new ResizeObserver(draw).observe(board);
const dlg=$('dialog');
function dialog(title,html){
 $('dialogTitle').textContent=title;$('body').innerHTML=html;
 if(!dlg.open)dlg.showModal()
}
$('close').onclick=()=>dlg.close();
$('help').onclick=()=>dialog('快速上手','<p>时间轴用 A 选择、B 剪刀，Ctrl+B 在播放头分割，M 打标记。拖两端裁切，右键查看更多。点击轨道名选择整轨，点击小锁保护轨道。点下方「快捷键」可查看完整列表。</p><p>在画面里点灯架或月亮，拖动改位置。拖框多选，Shift 加选，Alt 从任意位置框选，V 隐藏标记。选中灯组后按 F 只给所选组打灯。导入音乐前会备份当前方案。</p>'+
 '<p>① 空格播放或暂停。按 <kbd>F</kbd> 在当前拍子打灯，播放不中断。选中普通灯点时沿用它的参数，扇形全开后默认打单闪。</p>'+
 '<p>② 拖动灯点改时间，双击空白轨道添加单组灯。亮起时间指亮度峰值。选中后按 ← → 逐帧看，按住 Shift 再按方向键可移动灯点。</p>'+
 '<p>③ 按 <kbd>[</kbd> 和 <kbd>]</kbd> 设置 A、B，按 L 循环。滚轮横移，Ctrl + 滚轮缩放。定位按钮会把 A、B 设在目标前 2 秒和后 4 秒。</p>'+
 '<p>④ Ctrl+Z 撤销，Ctrl+S 保存副本。时间轴空白处拖框多选，Alt 从事件上框选，Ctrl+D 复制，可跨轨批量移动、改强度或删除。导出可以只输出 A–B 片段。预览音量与播放速度不影响导出。</p>'+
 '<p>追闪优先左右交替，单侧时上下交替。建议先低亮度试听，避免密集强闪。需要完全自己编排时，清空闪点后在全局灯光中选「仅手动打灯」。</p>');
async function copyPlan(label=''){
 project.pos=round(cursor());let res=await api('save',{show:project,copy:true,label});
 $('saved').textContent='✓ 已保存副本';return res.file
}
async function plans(){
 pause();
 let files=await api('files');
 dialog('舞台方案','<p>「应用参数」保留现有歌曲和时间轴。「载入」会切换完整工程。</p>'+
 '<div class="line"><input id="label" placeholder="版本名（可选）" maxlength="32"><button class="primary" id="copyPlan">另存副本</button></div>'+
 '<div class="line"><button id="paramsSave" class="sub">保存舞台参数</button><select id="paramsList" aria-label="舞台参数预设"></select><button id="paramsApply" class="sub">应用参数</button></div><span class="hint">内置参数会替换画幅、舞台组件和背景，保留当前歌曲、BPM 与事件。</span>'+
 '<div class="line"><select id="versions" aria-label="完整工程"></select><button id="load" class="sub">载入</button></div><hr>'+
 '<div class="line"><button id="clear" class="sub warn">清空闪点</button><button id="factory" class="sub">新建空白舞台</button><button id="openPlans" class="sub push">打开文件夹</button></div>'+
 '<span class="hint">载入、清空和恢复前都会自动备份。可从上方列表载入静音演示或自己的完整方案。</span>');
 setupParams();addProjectExchange(replace);
 if(!files.length){$('versions').add(new Option('还没有副本',''));$('load').disabled=true}
 for(let name of files)$('versions').add(new Option(name.slice(3,-5),name));
 $('copyPlan').onclick=async()=>{await copyPlan($('label').value);dlg.close();toast('已另存一份灯光方案')};
 $('openPlans').onclick=()=>api('open',{kind:'plans'});
 async function replace(p){
  await copyPlan('自动备份');remember();project=dup(p);resetEditSession();syncSong();sel=ordered().find(e=>Math.abs(e.at-p.pos)<.02)?.id||0;
  looping(false);tabs(false);refresh();seek(p.pos,true);changed();dlg.close();toast('已备份之前的方案，可撤销')
 }
 $('load').onclick=async()=>replace(await api('load',{file:$('versions').value}));
 $('factory').onclick=()=>{let d=prompt('无音乐舞台时长（秒，1–3600）','180');if(d===null)return;if(!Number.isFinite(+d)||+d<1||+d>3600)return toast('请输入 1–3600 秒');d=round(+d);replace({...original,duration:d,loop:[0,Math.min(6,d)],pos:Math.min(12,d/2)})};
 $('clear').onclick=()=>replace({...project,pos:round(t),events:project.events.filter(locked)})
}
$('plans').onclick=plans;
function showJob(){
 let busy=['running','stopping'].includes(job.state);
 $('export').innerHTML=ic('export')+(busy?'导出 '+Math.floor(job.value*100)+'%':'导出视频');
 if(!dlg.open||!$('exportArea'))return;
 let area=$('exportArea');
 if(busy){
  area.innerHTML='<progress max="1" value="'+job.value+'"></progress><p>'+(job.state==='stopping'?'正在取消…':'已完成 '+Math.floor(job.value*100)+'% · '+(job.frame||0)+' / '+(job.total||'…')+' 帧')+'</p>';
  $('go').disabled=true;$('stop').hidden=false
 }else{
  $('go').disabled=false;$('stop').hidden=true;
  area.textContent=job.state==='done'?'已生成 '+job.name:job.state==='error'?job.error:job.state==='cancelled'?'已取消本次导出':'';
 }
}
async function poll(){
 clearTimeout(polling);
 try{job=await api('status');showJob();
 if(job.state==='running'||job.state==='stopping'){polling=setTimeout(poll,850)}
 else if(job.state==='done')toast('视频已导出至「视频导出」文件夹');
 else if(job.state==='error')toast(job.error)
 }catch(e){polling=setTimeout(poll,2000)}
}
$('export').onclick=()=>{
 pause();if(webMode)return stageWeb.exportDialog();
 dialog('导出视频','<div class="line"><label>范围</label><select id="part"><option value="part">A–B 试灯 · '+time(project.loop[0])+' – '+time(project.loop[1])+'</option><option value="full">完整演出 · '+time(D)+'</option></select></div>'+
 '<div class="line"><label>格式</label><select id="format"><option value="mp4">播放版 MP4 · H.264 / AAC 320k</option><option value="mov">剪辑版 MOV · H.264 / 24 位 PCM</option></select></div>'+
 '<p>'+$('sizePreset').selectedOptions[0].text+'　30 fps　'+(project.song==='silent'?'无音轨':'使用当前歌曲')+'</p><div class="hint">文件按时间自动命名。导出使用点击时的设置，之后的调整不会改动正在生成的视频。</div>'+
 '<div id="exportArea"></div><div class="line"><button class="sub" id="output">打开导出目录</button><button id="stop" class="warn" hidden>取消导出</button><button id="go" class="primary push">开始导出</button></div>');
 $('output').onclick=()=>api('open',{kind:'output'});
 $('go').onclick=async()=>{
  $('go').disabled=true;
  try{await api('export',{show:project,part:$('part').value==='part',format:$('format').value});poll()}
  catch(e){$('go').disabled=false;$('exportArea').textContent=e.message}
 };
 $('stop').onclick=async()=>{await api('stop',{});poll()};showJob()
};
async function init(){
 const data=await api('init');lib=data.library;
 project=data.current;original=data.original;syncSong();
 if(data.alert)toast(data.alert);
 t=project.pos;sel=ordered().find(e=>Math.abs(e.at-t)<.02)?.id||0;
 historyButtons();refresh();seek(t,true);connect();tick();componentView();
 $('saved').textContent=webMode?'浏览器 · 自动保存':'✓ 自动保存已开启';job=data.job;if(job.state==='running')poll()
}
window.addEventListener('DOMContentLoaded',()=>init().catch(e=>{$('status').textContent='加载失败 · '+e.message;console.error(e)}));

