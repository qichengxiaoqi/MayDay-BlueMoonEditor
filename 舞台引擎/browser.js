'use strict';
// Standalone browser adapter. Media never leaves the current browser origin.
window.stageWeb=(()=>{
 const seed=stageSeed,library=new Map(),assets=new Map(),demoName='示例_星潮 · 24 秒静音演示.json';
 const example=window.stageShow;
 const exampleName=example?'示例_'+window.stageShowTitle+' · '+example.events.length+' 灯点 · 静音.json':'';
 const params=new URLSearchParams(location.search);
 const pink=params.get('tone')==='pink';
 const saveKey=example?'bluemoon.rehearsal.v1.'+(pink?'pink':'blue'):'stage.studio.v3.current';
 let db,renderer,ready=false,requested=false,last='';
 function openDB(){
  return new Promise((resolve,reject)=>{
   const request=indexedDB.open(example?'bluemoon-rehearsal-1':'stage-studio-3',1);
   request.onupgradeneeded=()=>{for(const s of ['assets','plans'])request.result.createObjectStore(s)};
   request.onerror=()=>reject(request.error);request.onsuccess=()=>resolve(request.result)
  })
 }
 function storage(store,action,...args){
  return new Promise((resolve,reject)=>{
   if(!db)return reject(Error('浏览器存储不可用，请允许此网站保存数据'));
   const tr=db.transaction(store,action==='put'?'readwrite':'readonly');
   const request=tr.objectStore(store)[action](...args);
   tr.oncomplete=()=>resolve(request.result);tr.onabort=()=>reject(tr.error||Error('浏览器空间不足'))
  })
 }
 function flush(p){
  try{localStorage.setItem(saveKey,JSON.stringify(p));return true}
  catch{$('saved').textContent='请下载工程备份';return false}
 }
 function validate(p){
  function check(ok){if(!ok)throw Error('工程数据无效，请使用完整的第三版 JSON')}
  const num=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
  const hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
  check(p.version===3&&num(p.duration,.35,3600)&&num(p.pos,0,p.duration+.001));
  check((p.song==='silent'||library.get(p.song)?.kind==='audio')&&Array.isArray(p.loop)&&p.loop.length===2&&p.loop.every(x=>num(x,0,p.duration+.001))&&p.loop[1]-p.loop[0]>=.09);
  const out=dup(seed.blank);
  for(const k of ['song','duration','pos'])out[k]=p[k];
  out.loop=p.loop.slice();
  for(const [c,a] of [[out.stage,p.stage],[out.config,p.config],...Object.keys(out.rigs).map(k=>[out.rigs[k],p.rigs[k]])]){
   for(const [k,v] of Object.entries(c)){
    if(!Object.hasOwn(a,k))continue;
    const value=a[k];
    if(k==='badge')check(value==='builtin'||library.get(value)?.kind==='badge');
    else if(k==='back')check(value==='stars'||['image','video'].includes(library.get(value)?.kind));
    else check(typeof v==='number'?num(value,-36000,36000):hex(value));
    c[k]=value
   }
  }
  const g=out.stage,c=out.config;
  g.legacy=0;
  for(const [key,a,b] of [['paper',0,150],['paperCount',1,8],['paperWidth',30,96],['paperY',730,980],
   ['paperRadius',100,1100],['paperAngle',10,140],['paperSec',.1,30],['paperDensity',5,100],['paperColors',1,6],['paperShape',0,1]])check(num(g[key],a,b));
  for(const key of ['paperCount','paperColors','paperShape'])check(Number.isInteger(g[key]));
  check(num(g.bpm,30,300)&&num(g.cycle,1,16)&&num(g.mr,24,630)&&num(g.crownScale,25,180)&&
   Number.isInteger(g.format)&&num(g.format,0,5)&&Number.isInteger(g.units)&&num(g.units,10,360));
  if(g.format>=4)check(num(g.units*(g.format===4?18:6),180,2160));
  for(const n of [c.heads,c.beams,...Object.values(out.rigs).map(r=>r.number)])check(Number.isInteger(n)&&num(n,0,8));
  for(const r of Object.values(out.rigs))check(num(r.length,30,135)&&num(r.cycle,1,16));
  const ids=new Set();
  for(const key of ['events','parts']){
   check(Array.isArray(p[key])&&p[key].length<=1800);
   out[key]=p[key].map(e=>{
    check(Number.isInteger(e.id)&&num(e.id,1,999999999)&&!ids.has(e.id)&&num(e.at,0,p.duration+.001)&&num(e.power,0,100));
    ids.add(e.id);
    const q={id:e.id,at:e.at,power:e.power,mute:!!e.mute};
    if(key==='parts'){
     check(partTypes.includes(e.kind)&&num(e.dur,0,3600)&&hex(e.a)&&hex(e.b));
     Object.assign(q,{kind:e.kind,dur:e.dur,a:e.a,b:e.b})
    }else{
     check(['flash','dark','fan','repeat','chase'].includes(e.type));q.type=e.type;
     for(const [k,a,b] of [['bank',1,15],['count',1,32],['interval',180,3000],['rise',0,3000],['hold',0,30000],['fade',0,5000]]){
      check(Number.isInteger(e[k])&&num(e[k],a,b));q[k]=e[k]
     }
    }
    if(e.crop){
     const [a,b]=sourceSpan(q);
     check(q.kind!=='stick'&&Array.isArray(e.crop)&&e.crop.length===2&&e.crop.every(v=>num(v,a-.001,b+.001))&&e.crop[1]>e.crop[0]);q.crop=e.crop
    }
    return q
   })
  }
  check(Array.isArray(p.markers||[])&&(p.markers||[]).length<=1000);
  out.markers=(p.markers||[]).map(m=>{check(num(m.at,0,p.duration+.001));return {at:m.at,label:String(m.label).slice(0,32)}});
  return out
 }
 async function api(name,d={}){
  if(name==='init'){
   let alert='';
   try{
    db=await openDB();
    for(const a of await storage('assets','getAll'))register(a)
   }catch{alert='浏览器不允许持久存储，请在普通窗口打开并下载工程备份'}
   let current=example?validate(example):dup(seed.demo);
   if(example&&pink)paintStage(current,true);
   try{const s=localStorage.getItem(saveKey);if(s)current=validate(JSON.parse(s))}
   catch{alert='无法读取上次工程，已载入演示，请检查本地存储和素材'}
   if(example&&current.song==='silent'&&current.duration===example.duration&&params.has('at')){
    const at=Number(params.get('at'));if(Number.isFinite(at))current.pos=clamp(at,0,current.duration)
   }
   return {current,original:dup(seed.blank),library:[...library.values()],alert,job:{state:'idle'}}
  }
  if(name==='validate')return validate(d.show);
  if(name==='fresh'){
   const {duration,bpm}=library.get(d.id),p=dup(seed.blank);
   p.stage.bpm=bpm;
   return Object.assign(p,{duration,pos:0,song:d.id,loop:[0,Math.min(6,duration)]})
  }
  if(name==='save'||name==='preset'){
   if(name==='save'&&!flush(d.show))throw Error('自动保存失败，请下载工程 JSON');
   if(!d.copy&&name==='save')return {};
   const label=String(d.label||'').trim().slice(0,32);
   const file=(name==='save'?'方案_':'参数_')+(label?label+'_':'')+new Date().toISOString().slice(0,23).replace('T',' ').replaceAll(':','-')+'.json';
   const obj=name==='save'?d.show:{stage:d.show.stage,rigs:d.show.rigs,config:d.show.config};
   await storage('plans','put',obj,file);return {file}
  }
  if(name==='params'||name==='files'){
   const full=name==='files',keys=db?await storage('plans','getAllKeys'):[];
   return [...(full?(example?[exampleName,demoName]:[demoName]):Object.keys(seed.looks).map(k=>'内置_'+k+'.json')),...keys.reverse().filter(k=>k.startsWith(full?'方案_':'参数_'))]
  }
  if(name==='load'&&example&&d.file===exampleName){
   const p=validate(example);if(pink)paintStage(p,true);return p
  }
  if(name==='load')return d.file===demoName?dup(seed.demo):validate(await storage('plans','get',d.file));
  if(name==='apply'){
   if(!d.name.startsWith('内置_'))return storage('plans','get',d.name);
   const p=dup(seed.blank);for(const [k,v] of Object.entries(seed.looks[d.name.slice(3,-5)]))Object.assign(p[k],v);
   return p
  }
  throw Error('未知操作')
 }
 function register(asset){
  library.set(asset.meta.id,asset.meta);assets.set(asset.meta.id,{...asset,url:URL.createObjectURL(asset.file)})
 }
 function analyze(audio){
  const count=Math.ceil(audio.duration*100),peaks=new Float32Array(count);
  for(let k=0;k<Math.min(2,audio.numberOfChannels);k++){
   const samples=audio.getChannelData(k);
   for(let i=0;i<samples.length;i+=3){
    const index=Math.floor(i*100/audio.sampleRate);peaks[index]=Math.max(peaks[index],Math.abs(samples[i]))
   }
  }
  const cap=Math.max(.001,peaks.slice().sort()[Math.floor(count*.995)]);
  const wave=Uint8Array.from(peaks,v=>Math.min(255,255*v/cap));
  let score=0,lag=50;
  const beat=peaks.slice(0,18000).map((v,i)=>Math.max(0,v-(peaks[i-1]||0)));
  for(let j=32;j<=100;j++){
   let s=0;for(let i=j;i<beat.length;i++)s+=beat[i]*beat[i-j];
   if(s>score){score=s;lag=j}
  }
  return {wave,bpm:Math.round(6000/lag*10)/10}
 }
 async function ingest(file,kind){
  const meta={title:file.name,id:Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join(''),kind};
  const asset={meta,file};
  if(kind==='audio'){
   const ctx=new AudioContext();
   try{
    const audio=await ctx.decodeAudioData(await file.arrayBuffer());
    if(audio.duration<.35||audio.duration>3600)throw Error('音乐长度应为 0.35 至 3600 秒');
    const {wave,bpm}=analyze(audio);asset.wave=wave;meta.duration=audio.duration;meta.bpm=bpm
   }finally{ctx.close()}
  }else if(kind==='bg'&&(/video/.test(file.type)||/\.(mov|webm|mp4|m4v|mkv)$/i.test(file.name))){
   const video=document.createElement('video');video.muted=true;
   const url=URL.createObjectURL(file);
   try{
    await new Promise((ok,no)=>{video.onloadeddata=ok;video.onerror=()=>no(Error('浏览器无法解码此背景视频'));video.src=url});
    meta.frames=Math.ceil(video.duration*30);meta.kind='video'
   }finally{URL.revokeObjectURL(url)}
  }else{
   const source=await createImageBitmap(file);
   try{
    const w=source.width,h=source.height;
    if(kind==='badge'){
     if(!['image/png','image/webp'].includes(file.type)||w*h>24000000||Math.max(w,h)>16384)throw Error('请选择不超过 2400 万像素的透明 PNG 或 WebP');
     const c=document.createElement('canvas'),s=Math.min(1,2048/Math.max(w,h));
     c.width=Math.max(1,w*s);c.height=Math.max(1,h*s);
     const ctx=c.getContext('2d');ctx.drawImage(source,0,0,c.width,c.height);
     const pixels=ctx.getImageData(0,0,c.width,c.height).data;
     let min=255,max=0;
     for(let i=3;i<pixels.length;i+=4){min=Math.min(min,pixels[i]);max=Math.max(max,pixels[i])}
     if(!max||min===255)throw Error('图标应同时包含可见和透明区域');
     meta.width=c.width;meta.height=c.height;
     asset.file=await new Promise(ok=>c.toBlob(ok,'image/png'))
    }else meta.kind='image'
   }finally{source.close()}
  }
  await storage('assets','put',asset,meta.id);register(asset);return meta
 }
 async function connect(){
  try{
   renderer=await createWebStage(seed,assets,()=>{last='';frame()});ready=true;frame();
   if(!renderer.gl)toast('当前浏览器仅支持简化预览，建议启用硬件加速')
  }catch(e){$('status').textContent='预览失败 · '+e.message;console.error(e)}
 }
 function frame(){
  if(!ready||requested)return;
  requested=true;
  requestAnimationFrame(()=>{
   requested=false;
   const i=clamp(Math.round(cursor()*30),0,Math.ceil(D*30)-1),key=i+':'+rev+':'+(playing?song.playbackRate:0);
   if(key===last)return;
   last=key;renderer.draw($('live'),project,i/30,project.stage.format%2?768:1024,576,playing?song.playbackRate:0);
   $('status').hidden=true
  })
 }

 function exportDialog(){
  const g=project.stage;
  const [width,height]=sizes[g.format]||[g.units*(g.format===4?32:8),g.units*(g.format===4?18:6)];
  const formats=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm'];
  const available=window.MediaRecorder?formats.filter(s=>MediaRecorder.isTypeSupported(s)):[];
  dialog('导出视频 · 浏览器录制','<div class="line"><label>范围</label><select id="part"><option value="part">A–B · '+time(project.loop[0])+' – '+time(project.loop[1])+'</option><option value="full">完整演出 · '+time(D)+'</option></select></div><div class="line"><label>格式</label><select id="format"></select></div><p>'+width+' × '+height+' · 目标 30 fps · '+(project.song==='silent'?'无音轨':'当前音乐')+'</p><div class="hint">请让本页保持在前台，录制时间约等于片段时长。性能不足时可能掉帧，正式演出可用本机版逐帧导出。</div><progress value="0" max="1" id="recBar"></progress><div id="recInfo"></div><div class="line"><button class="warn" id="stop" hidden>取消录制</button><button class="primary push" id="go">开始录制</button></div>');
  for(const name of ['mp4','webm']){
   const mime=available.find(v=>v.includes(name));
   if(mime)$('format').add(new Option(name.toUpperCase(),mime))
  }
  if(!available.length||!ready){$('go').disabled=true;$('recInfo').textContent='当前浏览器无法录制，请使用新版 Chrome 或 Edge';return}
  $('go').onclick=async()=>{
   const info=$('recInfo'),bar=$('recBar'),go=$('go'),stop=$('stop');
   const [left,right]=$('part').value==='part'?project.loop:[0,D];
   const mime=$('format').value,canvas=document.createElement('canvas');
   let stream,ctx,rec,aborted=false,src;
   const abort=()=>{aborted=true;if(rec?.state==='recording')rec.stop()};
   const hidden=()=>{if(document.hidden)abort()};
   dlg.addEventListener('close',abort);document.addEventListener('visibilitychange',hidden);
   stop.onclick=abort;stop.hidden=false;go.disabled=true;info.textContent='正在准备画面…';bar.value=0;
   try{
    if(project.song!=='silent'){
     ctx=new AudioContext();await ctx.resume();
     src=ctx.createBufferSource();src.buffer=await ctx.decodeAudioData(await assets.get(project.song).file.arrayBuffer())
    }
    if(aborted)return;
    renderer.draw(canvas,project,left,width,height,0);
    stream=canvas.captureStream(30);
    if(src){
     const out=ctx.createMediaStreamDestination();src.connect(out);
     const silence=ctx.createConstantSource();
     silence.offset.value=0;silence.connect(out);silence.start();
     stream.addTrack(out.stream.getAudioTracks()[0])
    }
    rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:Math.min(32000000,Math.max(5000000,width*height*7)),audioBitsPerSecond:256000});
    const chunks=[];
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    const ended=new Promise((ok,no)=>{rec.onstop=ok;rec.onerror=e=>no(e.error)});
    rec.start(1000);const now=()=>ctx?ctx.currentTime:performance.now()/1000;
    const start=now();if(src)src.start(0,left,right-left);
    info.textContent='录制中 · 请保持页面在前台';
    const render=()=>{
     if(aborted||rec.state!=='recording')return;
     const at=left+now()-start;
     if(at>=right){
      // Flush pending AAC/Opus packets. The source stops at the chosen out-point.
      bar.value=1;
      if(ctx&&at<right+.105){
       renderer.draw(canvas,project,Math.max(left,right-1/30),width,height,0);
       requestAnimationFrame(render)
      }else rec.stop();
      return
     }
     try{renderer.draw(canvas,project,at,width,height,1);bar.value=(at-left)/(right-left);requestAnimationFrame(render)}
     catch{abort()}
    };
    render();await ended;
    if(aborted){info.textContent='录制已取消';return}
    if(!chunks.length)throw Error('未录到画面，请尝试另一种格式');
    const blob=new Blob(chunks,{type:rec.mimeType});
    downloadBlob(blob,'舞台_'+Date.now()+(mime.includes('mp4')?'.mp4':'.webm'));
    bar.value=1;info.textContent='已生成视频，请查看浏览器下载'
   }catch(e){info.textContent='录制未完成 · '+e.message}
   finally{
    dlg.removeEventListener('close',abort);document.removeEventListener('visibilitychange',hidden);
    stream?.getTracks().forEach(tr=>tr.stop());ctx?.close();stop.hidden=true;go.disabled=false;
    last='';frame()
   }
  }
 }
 return {api,flush,ingest,connect,frame,exportDialog,url:id=>assets.get(id)?.url,wave:id=>assets.get(id)?.wave}
})();
