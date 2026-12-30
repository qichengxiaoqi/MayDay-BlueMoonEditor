'use strict';
// Render the same six faders to PCM for both the media library and standalone WAVs.
function mixWav(tracks,gains){
 const n=tracks[0][0].length;
 if(!gains.some(g=>g>0))throw Error('请至少打开一条有音量的轨道');
 const active=tracks.map((ch,i)=>({ch,g:gains[i]})).filter(v=>v.g>0);
 let peak=0;
 for(let c=0;c<2;c++)for(let i=0;i<n;i++){
  let v=0;
  for(const a of active)v+=a.g*a.ch[c][i];
  peak=Math.max(peak,Math.abs(v))
 }
 if(!Number.isFinite(peak))throw Error('分轨数据异常');
 const scale=peak>.999?.999/peak:1;
 const header=new DataView(new ArrayBuffer(44)),size=n*6;
 function tag(i,s){for(let j=0;j<s.length;j++)header.setUint8(i+j,s.charCodeAt(j))}
 tag(0,'RIFF');tag(8,'WAVEfmt ');tag(36,'data');
 for(const [k,v] of [[4,size+36],[16,16],[24,44100],[28,264600],[40,size]])header.setUint32(k,v,true);
 for(const [k,v] of [[20,1],[22,2],[32,6],[34,24]])header.setUint16(k,v,true);
 const parts=[header];
 for(let base=0;base<n;base+=65536){
  const end=Math.min(base+65536,n),bytes=new Uint8Array((end-base)*6);
  let j=0;
  for(let i=base;i<end;i++)for(let c=0;c<2;c++){
   let v=0;
   for(const a of active)v+=a.g*a.ch[c][i];
   const sample=Math.round(v*8388607*scale);
   bytes[j++]=sample;bytes[j++]=sample>>8;bytes[j++]=sample>>16
  }
  parts.push(bytes)
 }
 return {blob:new Blob(parts,{type:'audio/wav'}),scale}
}

function startMixer(){
 const {store,data,mb,missing,ensure,saveLocal}=stemFiles;
 const names=['主唱','和声','鼓','吉他','贝斯','其他乐器'];
 const colors=['#7fb8ff','#cf9fff','#ffb366','#57dbc5','#fa8db4','#8d9eff'];
 const modes=[['去主唱',0,100],['演出 15%',15,100],['纯伴奏',0,0],['原声比例',100,100]];
 const here=location.protocol==='file:'&&/Electron/.test(navigator.userAgent)?'桌面版 · BlueMoonEditor 用户数据':'当前浏览器 · 此站点数据';
 const button=$('mixDesk');
 button.onclick=async()=>{
  if(!project)return;
  pause();
  const songId=project.song;
  const session=new AbortController();
  let sourceId=songId,tracks=null,quality='normal',controller,busy=false,closed=false;
  let ctx,nodes=[],buffers=[],position=cursor(),origin=0,tick;
  let prefs={source:'auto',base:''},state=names.map(()=>({volume:100,mute:false,solo:false}));
  const live=()=>!closed&&dlg.open&&$('mixRoot')===root;
  const gains=()=>state.map(a=>a.mute||(!a.solo&&state.some(b=>b.solo))?0:a.volume/100);
  function stop(){
   if(nodes.length)position=clamp(ctx.currentTime-origin,0,seconds());
   for(const a of nodes){a.src.onended=null;a.src.stop();a.src.disconnect();a.gain.disconnect()}
   nodes=[];cancelAnimationFrame(tick);
   if($('mixPlay'))$('mixPlay').textContent='▶ 试听'
  }
  function dispose(){
   closed=true;stop();controller?.abort();session.abort();ctx?.close();buffers=[];tracks=null;
   dlg.classList.remove('mixOpen');$('close').disabled=false
  }
  function seconds(){return tracks?tracks[0][0].length/44100:0}
  function report(message,p){
   if(!live())return;
   $('mixMsg').textContent=message;
   $('mixBar').hidden=p===undefined;
   if(p!==undefined)$('mixBar').value=p
  }
  function lock(flag,cancel=false){
   busy=flag;
   root.querySelectorAll('input,button,select').forEach(el=>el.disabled=flag);
   $('mixCancel').disabled=false;$('mixCancel').hidden=!flag||!cancel;
   $('close').disabled=flag&&!cancel;
   if(!flag)$('mixBar').hidden=true
  }
  function task(fn,cancel=false){
   return async()=>{
    if(!live()||busy)return;
    stop();controller=new AbortController();lock(true,cancel);
    try{await fn(controller.signal)}
    catch(e){
     if(live())report(controller.signal.aborted?'已取消，已校验的文件会保留':String(e.message||e))
    }finally{if(live()){lock(false);await status().catch(()=>{})}}
   }
  }
  dialog('分轨混音','<div id="mixRoot"></div>');
  const root=$('mixRoot');
  dlg.classList.add('mixOpen');dlg.addEventListener('close',dispose,{once:true});
  dlg.addEventListener('cancel',e=>{if(busy&&$('close').disabled)e.preventDefault()},{signal:session.signal});
  root.innerHTML=`
    <div class="mixTop"><div><b id="mixName"></b><small id="mixInfo"></small></div>
      <button class="sub" id="mixSettings">模型设置</button></div>
    <div id="mixSetup" hidden>
      <label>下载来源 <select id="mixSource">
        <option value="auto">自动 · 国内镜像优先，失败换原站</option>
        <option value="cn">仅国内镜像 · HF Mirror / npmmirror</option>
        <option value="direct">仅原站 · Hugging Face / jsDelivr</option>
        <option value="custom">自定义目录</option>
      </select></label>
      <input hidden type="url" id="mixBase" aria-label="自定义下载目录" placeholder="https://example.org/models/">
      <small id="mixHelp" hidden>将以下五个原名文件放在同一目录。需支持跨域读取，自定义源不会自动切换。</small>
      <div id="mixList"></div>
      <div class="mixActions">
        <button id="saveSource" class="sub">保存设置</button>
        <button id="mixImport" class="sub">导入已有文件</button>
        <input id="modelFiles" type="file" hidden multiple accept=".js,.mjs,.wasm,.onnx">
        <button id="clearModels" class="warn">清理模型</button>
        <button id="mixDownload" class="primary push">下载缺失文件</button>
      </div>
    </div>
    <div id="mixPanel">
      <div id="mixStart">
        <div class="mixArt"><div class="mixBars"></div>
          <b>把主唱留给现场。</b>
          <span>主唱、和声、鼓、吉他、贝斯和其他乐器，六轨独立调节。</span></div>
        <div class="mixActions">
          <select id="mixQuality" aria-label="分轨质量"><option value="normal">标准 · 25% 重叠</option><option value="high">精细 · 50% 重叠与双向降噪</option></select>
          <button class="primary push" id="mixRun">开始分轨</button>
        </div>
        <small>使用本机 CPU，整曲可能耗时数十分钟或更长。关闭窗口会取消，建议先试短片。支持 10 分钟以内的音频。六轨缓存约每分钟 127 MB。</small>
      </div>
      <div id="mixBoard" hidden>
        <div class="mixActions" id="mixModes"></div>
        <div id="mixRows"></div>
        <div class="mixActions mixTransport"><button id="mixPlay" class="sub">▶ 试听</button>
          <span id="mixTime"></span><input type="range" min="0" step=".01" id="mixSeek" aria-label="分轨试听位置"><span id="mixDuration"></span></div>
        <div class="mixActions"><button id="mixAgain">重新分轨</button>
          <button id="mixWav" class="sub push">导出混音 WAV</button>
          <button id="mixApply" class="primary">应用到时间轴</button>
        </div>
        <small>应用会新建一份混音并保留原曲、灯点和舞美。静音与独听也会写入，峰值超限时自动等比降低音量。</small>
      </div>
    </div>
    <div class="mixFooter"><div><span id="mixCache"></span><small id="mixWhere"></small></div>
      <button id="mixCancel" hidden class="warn">取消任务</button></div>
    <progress hidden id="mixBar" max="1"></progress><span role="status" id="mixMsg"></span>`;
  $('mixWhere').textContent='保存位置 · '+here+' / IndexedDB / BlueMoonAudio。'+(stemFiles.desktop?'自动识别系统下载目录中的同名文件。':'音乐只在本机处理。');
  $('mixName').textContent=getMedia(songId)?.title||'尚未导入音乐';
  $('mixInfo').textContent=songId==='silent'?'可先下载模型，也可直接导入音频':time(D,false)+'  ·  立体声  /  44.1 kHz  /  24-bit WAV';
  root.querySelector('.mixBars').innerHTML=Array.from({length:75},(_,i)=>'<i style="height:'+Math.round(6+32*Math.sin(i*.13)**2+19*Math.sin(i*2.31)**2)+'px"></i>').join('');
  function showSetup(show){
   stop();$('mixSetup').hidden=!show;$('mixPanel').hidden=show;$('mixSettings').textContent=show?'返回混音':'模型设置'
  }
  $('mixSettings').onclick=()=>showSetup($('mixSetup').hidden);
  $('mixCancel').onclick=()=>controller?.abort();
  async function status(){
   const need=await missing();if(!live())return;
   const total=data.reduce((s,f)=>s+f.bytes,0),remain=need.reduce((s,f)=>s+f.bytes,0);
   $('mixCache').textContent=(remain?'还需下载 '+mb(remain):'已缓存全部模型')+'  ·  共 '+mb(total)+'  ·  '+({auto:'国内镜像优先',cn:'国内镜像',direct:'原站',custom:'自定义源'})[prefs.source];
   $('mixList').innerHTML=data.map(f=>'<div><span>'+f.name+'</span><span>'+mb(f.bytes)+'</span><b>'+(need.includes(f)?'待下载':'已缓存')+'</b></div>').join('');
   $('mixDownload').textContent=remain?'下载 '+mb(remain):'校验文件';
   $('mixRun').textContent=songId==='silent'?'导入音乐':remain?'下载并分轨':'开始分轨';
   $('mixQuality').hidden=songId==='silent'
  }
  async function savePrefs(){
   const source=$('mixSource').value;
   const base=source==='custom'?stemFiles.base($('mixBase').value):prefs.base;
   prefs={source,base};await store('source','put',prefs)
  }
  $('mixSource').onchange=()=>{$('mixHelp').hidden=$('mixBase').hidden=$('mixSource').value!=='custom'};
  $('saveSource').onclick=task(async()=>{await savePrefs();report('下载设置已保存')});
  $('mixDownload').onclick=task(async signal=>{
   await savePrefs();await ensure(prefs,signal,report,false);report('文件已校验，离线可用')
  },true);
  $('clearModels').onclick=task(async()=>{
   if(!confirm('仅清理模型和推理运行库？音乐、分轨和调音记录会保留。'))return;
   for(const f of data)await store(f.hash,'delete');
   report('模型缓存已清理')
  });
  $('mixImport').onclick=()=>$('modelFiles').click();
  $('modelFiles').onchange=task(async()=>{
   const files=[...$('modelFiles').files];$('modelFiles').value='';
   const n=await saveLocal(files,report);report('已校验并导入 '+n+' 个文件')
  });
  function runWorker(files,input,hq,signal){
   return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const url=URL.createObjectURL(new Blob(['('+stemEngine.toString()+')()'],{type:'text/javascript'}));
    const worker=new Worker(url);
    const done=(err,value)=>{
     signal.removeEventListener('abort',cancel);
     worker.terminate();URL.revokeObjectURL(url);
     if(err)reject(err);else resolve(value)
    };
    const cancel=()=>done(Error('已取消'));
    worker.onerror=()=>done(Error('本机推理失败，请检查可用内存或改用较短的音频'));
    worker.onmessage=({data:d})=>{
     if(d.tracks)done(null,d.tracks);
     else if(d.error)done(Error('分轨失败 · '+d.error));
     else report(d.title,d.progress)
    };
    signal.addEventListener('abort',cancel,{once:true});
    worker.postMessage({files,input,hq},[...files,...input.map(a=>a.buffer)])
   })
  }
  async function separate(signal){
   if(D>600)throw Error('当前音频超过 10 分钟，请先分段');
   buffers=[];
   if(!crypto.subtle)throw Error('需要 HTTPS 或本地安全环境');
   const files=await ensure(prefs,signal,report,true);
   report('正在解码本地音频',0);
   const url=webMode?stageWeb.url(sourceId):'song.wav?id='+sourceId;
   const res=await fetch(url,{signal});
   if(!res.ok)throw Error('找不到本地音频，请重新导入');
   const decoder=new OfflineAudioContext(2,1,44100);
   const buf=await decoder.decodeAudioData(await res.arrayBuffer());
   if(buf.numberOfChannels>2)throw Error('请先转换为立体声或单声道');
   const input=[0,Math.min(buf.numberOfChannels-1,1)].map(i=>buf.getChannelData(i).slice());
   const q=$('mixQuality').value;
   const result=await runWorker(files,input,q==='high',signal);
   signal.throwIfAborted();quality=q;tracks=result;buffers=[];
   report('正在保存六轨',1);
   try{
    await store('tracks:'+sourceId,'put',{quality,rows:tracks.map(row=>row.map(ch=>new Blob([ch])))});
    report('分轨完成 · 可独听、下载或调节各轨')
   }catch{report('分轨完成但缓存空间不足，关闭前请导出 WAV')}
   if(live())showBoard()
  }
  $('mixRun').onclick=songId==='silent'?()=>{dlg.close();$('audioFile').click()}:task(separate,true);
  function drawLevels(){
   const levels=gains();
   state.forEach((a,i)=>{
    $('fader'+i).value=a.volume;$('value'+i).textContent=a.volume+'%';
    $('fader'+i).style.setProperty('--fill',a.volume/2+'%');
    $('mute'+i).setAttribute('aria-pressed',String(a.mute));
    $('solo'+i).setAttribute('aria-pressed',String(a.solo));
    $('row'+i).classList.toggle('quiet',!levels[i]);
    if(nodes[i])nodes[i].gain.gain.setTargetAtTime(levels[i],ctx.currentTime,.012)
   });
   for(const [i,m] of modes.entries()){
    $('preset'+i).setAttribute('aria-pressed',String(levels.every((g,k)=>g===(k<2?m[k+1]/100:1))))
   }
  }
  function edit(){
   drawLevels();store('faders:'+songId,'put',state).catch(()=>report('调音参数未能保存'))
  }
  function showBoard(){
   $('mixStart').hidden=true;$('mixBoard').hidden=false;
   $('mixInfo').textContent=(quality==='high'?'精细':'标准')+'分轨 · 44.1 kHz / 24-bit WAV · 缓存于本机';
   $('mixModes').innerHTML=modes.map((m,i)=>'<button class="sub" id="preset'+i+'">'+m[0]+'</button>').join('');
   modes.forEach((m,i)=>$('preset'+i).onclick=()=>{
    state.forEach((a,j)=>Object.assign(a,{volume:j<2?m[j+1]:100,solo:false,mute:false}));edit()
   });
   $('mixRows').innerHTML=names.map((name,i)=>`
     <div id="row${i}" class="mixRow" style="--ink:${colors[i]}">
      <b>${name}</b>
      <button class="ms" id="mute${i}" title="静音" aria-label="静音${name}">静音</button>
      <button class="ms" id="solo${i}" title="单独试听，可多选" aria-label="独听${name}">独听</button>
      <input id="fader${i}" type="range" min="0" max="200" step="1" aria-label="${name}音量">
      <output id="value${i}" for="fader${i}"></output>
      <button id="wav${i}" aria-label="导出${name}原始分轨" title="导出单轨 WAV，使用原始分离音量">WAV ↓</button>
     </div>`).join('');
   names.forEach((name,i)=>{
    for(const k of ['mute','solo'])$(k+i).onclick=()=>{
     const a=state[i];a[k]=!a[k];if(a[k])a[k==='mute'?'solo':'mute']=false;edit()
    };
    $('fader'+i).oninput=e=>{state[i].volume=+e.target.value;edit()};
    $('fader'+i).ondblclick=()=>{state[i].volume=100;edit()};
    $('wav'+i).onclick=task(()=>render('one',i))
   });
   $('mixDuration').textContent=time(seconds(),false);
   $('mixSeek').max=seconds();position=Math.min(position,seconds());
   if(position>seconds()-.05)position=0;
   clockMix();drawLevels()
  }
  $('mixAgain').onclick=()=>{
   stop();$('mixStart').hidden=false;$('mixBoard').hidden=true;
   report('重做后替换分轨缓存，已应用的混音文件会保留')
  };
  function clockMix(){
   if(nodes.length)position=clamp(ctx.currentTime-origin,0,seconds());
   $('mixSeek').value=position;$('mixTime').textContent=time(position,false);
   $('mixSeek').style.setProperty('--fill',100*position/seconds()+'%');
   if(nodes.length)tick=requestAnimationFrame(clockMix)
  }
  function listen(){
   if(!tracks)return;
   if(!ctx)ctx=new AudioContext({sampleRate:44100});
   ctx.resume().catch(()=>report('无法开启试听，请检查音频设备'));
   if(!buffers.length)buffers=tracks.map(row=>{
    const b=ctx.createBuffer(2,row[0].length,44100);
    row.forEach((ch,c)=>b.copyToChannel(ch,c));return b
   });
   const levels=gains(),start=ctx.currentTime+.05;
   if(position>=seconds()-.01)position=0;
   origin=start-position;
   nodes=buffers.map((buf,i)=>{
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=buf;gain.gain.value=levels[i];src.connect(gain);gain.connect(ctx.destination);
    src.start(start,position);return {src,gain}
   });
   nodes[0].src.onended=()=>{stop();position=0;clockMix()};
   $('mixPlay').textContent='Ⅱ 暂停';clockMix()
  }
  $('mixPlay').onclick=()=>nodes.length?stop():listen();
  $('mixSeek').oninput=e=>{
   const at=Number(e.target.value),playing=nodes.length;stop();position=at;
   if(playing)listen();else clockMix()
  };
  async function render(action,i){
   report('正在生成无损 WAV…');
   await new Promise(ok=>setTimeout(ok,20));
   const values=action==='one'?names.map((_,k)=>Number(k===i)):gains();
   const {blob,scale}=mixWav(tracks,values);
   const title=getMedia(sourceId).title.replace(/\.[^.]+$/,'').slice(0,56);
   const filename=title+'_'+(action==='one'?names[i]:'舞台混音')+'.wav';
   const adjusted=scale<1?' · 已防削波 '+(20*Math.log10(scale)).toFixed(1)+' dB':'';
   if(action!=='apply'){
    downloadBlob(blob,filename);report('已生成 '+filename+adjusted);return
   }
   if(songId!==project.song||Math.abs(seconds()-D)>.08)throw Error('时长或音源已变化，请重新打开分轨混音');
   const file=new File([blob],filename,{type:'audio/wav'});
   let a;
   if(webMode)a=await stageWeb.ingest(file,'audio');
   else{
    const resp=await fetch('api/import?kind=audio&file='+encodeURIComponent(filename),{method:'POST',body:file});
    a=await resp.json();if(!resp.ok)throw Error(a.error)
   }
   lib.push(a);
   await store('parent:'+a.id,'put',sourceId);await store('faders:'+a.id,'put',state);
   await copyPlan('混音前');
   if(!live()||songId!==project.song)return;
   remember();project.song=a.id;project.pos=round(cursor());
   syncSong();refresh();seek(project.pos,true);changed();dlg.close();
   toast('已应用混音，灯光编排已保留，可撤销'+adjusted)
  }
  $('mixApply').onclick=task(()=>render('apply'));
  $('mixWav').onclick=task(()=>render('mix'));
  lock(true);
  try{
   prefs=await store('source')||prefs;
   if(!live())return;
   $('mixSource').value=prefs.source;$('mixBase').value=prefs.base;
   $('mixSource').onchange();
   try{await stemFiles.discover()}catch{report('未能自动识别下载，请使用模型设置导入')}
   await status();
   if(songId!=='silent'){
    sourceId=await store('parent:'+songId)||songId;
    const cache=await store('tracks:'+sourceId);
    state=await store('faders:'+songId)||state;
    if(cache&&live()){
     report('正在读取分轨缓存…');
     quality=cache.quality;
     tracks=await Promise.all(cache.rows.map(row=>Promise.all(row.map(async b=>new Float32Array(await b.arrayBuffer())))));
     if(live()){showBoard();report('已恢复本机分轨 · 无需重新计算')}
    }
   }
  }catch{report('本地缓存不可用，请开启站点存储权限后重试')}
  finally{if(live())lock(false)}
 }
}
if(typeof document!=='undefined')startMixer();
