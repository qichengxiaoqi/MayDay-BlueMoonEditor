'use strict';
// Only executable/model bytes matching these locally pinned SHA-256 values enter the worker.
const stemFiles=(()=>{
 const cdn='onnxruntime-web@1.31.1/dist/';
 const data=[
  ['ort.wasm.min.js',53796,'b8a78c408c40da65fdc8ba0846f7b2948e92a4c6d6b23cc8e4165e428ad95443'],
  ['ort-wasm-simd-threaded.mjs',24738,'30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3'],
  ['ort-wasm-simd-threaded.wasm',14848852,'4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d'],
  ['htdemucs_6s_fp16weights.onnx',136428532,'7ce55792e2231c93fbf92de95f5fd5b3a5e6c89f7db690dfd693e8f1dce56869','StemSplitio/htdemucs-6s-onnx/resolve/main/'],
  ['UVR_MDXNET_KARA_2.onnx',52786726,'bf32e15105a09c0f7dddd2b67346146334d6f3ecb399ed7638eba2ab07cbf5f4','masszhou/mdxnet/resolve/main/']
 ].map(([name,bytes,hash,dir])=>({name,bytes,hash,
  cn:(dir?'https://hf-mirror.com/'+dir:'https://registry.npmmirror.com/onnxruntime-web/1.31.1/files/dist/')+name,
  direct:(dir?'https://huggingface.co/'+dir:'https://cdn.jsdelivr.net/npm/'+cdn)+name
 }));
 const mb=n=>(n/1e6).toFixed(n<1e6?2:1)+' MB';
 const dbName='BlueMoonAudio';
 const desktop=typeof navigator!=='undefined'&&/Electron/.test(navigator.userAgent);
 let db;
 function open(){
  if(!db)db=new Promise((ok,no)=>{
   const req=indexedDB.open(dbName,1);
   req.onupgradeneeded=()=>req.result.createObjectStore('cache');
   req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
  });
  return db
 }
 async function store(key,action='get',value){
  const conn=await open();
  return new Promise((ok,no)=>{
   const mode=action==='get'||action==='getKey'?'readonly':'readwrite';
   const t=conn.transaction('cache',mode),s=t.objectStore('cache');
   const r=action==='put'?s.put(value,key):s[action](key);
   t.oncomplete=()=>ok(r.result);
   t.onabort=()=>no(Error('存储空间不足或缓存不可用，请检查剩余空间'))
  })
 }
 function base(raw){
  let u;
  try{u=new URL(raw.trim())}catch{throw Error('请输入可访问的 HTTPS 目录地址')}
  if(!(u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))||
     u.username||u.password||u.search||u.hash)throw Error('自定义源请用 HTTPS 目录，不带账户、查询参数或片段');
  return u.href.replace(/\/?$/,'/')
 }
 function urls(file,prefs){
  if(prefs.source==='custom')return [base(prefs.base)+file.name];
  if(prefs.source==='direct')return [file.direct];
  return prefs.source==='cn'?[file.cn]:[file.cn,file.direct]
 }
 async function check(file,blob){
  if(blob.size!==file.bytes)throw Error(file.name+' 文件大小不符');
  const raw=await blob.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',raw);
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!==file.hash)throw Error(file.name+' 校验未通过');
  return raw
 }
 async function saveLocal(files,notice){
  const known=data.filter(f=>files.some(x=>x.name===f.name));
  if(!known.length)throw Error('未找到匹配文件，请按清单选择原文件');
  for(const f of known){
   notice('校验 '+f.name);
   const blob=files.find(x=>x.name===f.name);
   await check(f,blob);await store(f.hash,'put',blob.slice())
  }
  return known.length
 }
 async function fetchOne(f,url,signal,report){
  const timer=new AbortController();
  let alarm;
  const reset=()=>{clearTimeout(alarm);alarm=setTimeout(()=>timer.abort(),45000)};
  reset();
  try{
   const address=desktop&&url===f.cn?'bmfiles://mirror/'+f.name:url;
   const res=await fetch(address,{signal:AbortSignal.any([signal,timer.signal]),credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
   if(!res.ok)throw Error('HTTP '+res.status);
   const reader=res.body.getReader(),chunks=[];
   let done=0,last=0;
   while(true){
    const r=await reader.read();if(r.done)break;
    reset();done+=r.value.length;
    if(done>f.bytes){await reader.cancel();throw Error('大小不匹配')}
    chunks.push(r.value);
    if(performance.now()-last>130){last=performance.now();report(done)}
   }
   const blob=new Blob(chunks),raw=await check(f,blob);
   signal.throwIfAborted();await store(f.hash,'put',blob);
   return raw
  }finally{clearTimeout(alarm)}
 }
 async function ensure(prefs,signal,notify,forRun){
  const out=[];
  for(const [i,f] of data.entries()){
   signal.throwIfAborted();
   const cached=await store(f.hash);
   let buf;
   if(cached){
    notify('核对缓存 · '+f.name,i/data.length);
    try{buf=await check(f,cached)}catch{await store(f.hash,'delete')}
   }
   if(!buf){
    for(const url of urls(f,prefs)){
     signal.throwIfAborted();
     const report=n=>notify(new URL(url).hostname+' · '+mb(n)+' / '+mb(f.bytes)+' · '+f.name,(i+n/f.bytes)/data.length);
     report(0);
     try{buf=await fetchOne(f,url,signal,report);break}
     catch(err){
      signal.throwIfAborted();
      if(url===urls(f,prefs).at(-1))throw Error(f.name+' 下载失败 · '+err.message+'。请切换来源或导入本地文件')
     }
    }
   }
   if(forRun)out.push(buf)
  }
  return out
 }
 async function missing(){
  const keys=await Promise.all(data.map(f=>store(f.hash,'getKey')));
  return data.filter((_,i)=>!keys[i])
 }
 async function discover(){
  if(!desktop)return;
  for(const file of await missing()){
   const resp=await fetch('bmfiles://local/'+file.name);
   if(resp.status!==200)continue;
   const blob=await resp.blob();
   await check(file,blob);await store(file.hash,'put',blob)
  }
 }
 return {data,store,urls,base,missing,mb,saveLocal,ensure,dbName,desktop,discover}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=stemFiles.data;
