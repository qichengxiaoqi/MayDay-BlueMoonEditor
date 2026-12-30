'use strict';
// Serialized into an isolated worker by mixer.js. No user audio traverses the network.
function stemEngine(){
 const rate=44100, block=343980, fftSize=5120, bins=2048, frames=256, hop=1024, span=hop*(frames-1);
 const zeros=n=>new Float32Array(n), stereo=n=>[zeros(n),zeros(n)];
 const pi=Math.PI;
 // Real and imaginary planes, forward sign. 5120 = five 1024-point radix-2 transforms.
 function fftPlan(){
  const n=fftSize,m=n/5,ar=zeros(n),ai=zeros(n),cos=zeros(n),sin=zeros(n);
  const reverse=new Uint16Array(m);
  for(let k=0;k<n;k++){
   cos[k]=Math.cos(2*pi*k/n);sin[k]=-Math.sin(2*pi*k/n)
  }
  for(let k=1;k<m;k++)reverse[k]=(reverse[k>>1]>>1)|((k&1)<<9);
  return function fft(re,im,inverse=false){
   for(let j=0;j<5;j++){
    const base=j*m;
    for(let i=0;i<m;i++){
     const u=5*reverse[i]+j;
     ar[base+i]=re[u];ai[base+i]=inverse?-im[u]:im[u]
    }
    for(let step=2;step<=m;step*=2){
     const half=step/2;
     for(let offset=base;offset<base+m;offset+=step){
      for(let i=offset,k=0;i<offset+half;i++,k+=n/step){
       const a=i+half,x=ar[a]*cos[k]-ai[a]*sin[k],y=ar[a]*sin[k]+ai[a]*cos[k];
       ar[a]=ar[i]-x;ai[a]=ai[i]-y;ar[i]+=x;ai[i]+=y
      }
     }
    }
   }
   for(let k=0;k<n;k++){
    let u=k%m,x=ar[u],y=ai[u];
    for(let j=1;j<5;j++){
     u+=m;const p=k*j%n;
     x+=ar[u]*cos[p]-ai[u]*sin[p];y+=ar[u]*sin[p]+ai[u]*cos[p]
    }
    re[k]=inverse?x/n:x;im[k]=inverse?-y/n:y
   }
  }
 }
 const fft=fftPlan(),win=Float32Array.from({length:fftSize},(_,i)=>.5-.5*Math.cos(2*pi*i/fftSize));
 function reflect(i,n){
  if(i>=0&&i<n)return i;
  const period=2*(n-1),p=Math.abs(i)%period;
  return p<n?p:period-p
 }
 // UVR KARA 2 expects [L.real,L.imag,R.real,R.imag] with centered Hann windows.
 function encode(x){
  const data=zeros(4*bins*frames),r=zeros(fftSize),im=zeros(fftSize);
  for(let c=0;c<2;c++)for(let t=0;t<frames;t++){
   const base=t*hop-fftSize/2;
   for(let i=0;i<fftSize;i++)r[i]=win[i]*x[c][reflect(i+base,span)];
   im.fill(0);fft(r,im);
   for(let f=3;f<bins;f++){
    const ix=(2*c*bins+f)*frames+t;
    data[ix]=r[f];data[ix+bins*frames]=im[f]
   }
  }
  return data
 }
 function decode(data){
  const x=stereo(span),w=zeros(span),r=zeros(fftSize),im=zeros(fftSize);
  for(let t=0;t<frames;t++){
   const base=t*hop-fftSize/2;
   for(let c=0;c<2;c++){
    r.fill(0);im.fill(0);
    for(let f=0;f<bins;f++){
     const ix=(2*c*bins+f)*frames+t;
     r[f]=data[ix];im[f]=data[ix+bins*frames];
     if(f){r[fftSize-f]=r[f];im[fftSize-f]=-im[f]}
    }
    fft(r,im,true);
    for(let i=Math.max(-base,0);i<Math.min(fftSize,span-base);i++){
     x[c][i+base]+=r[i]*win[i];
     if(!c)w[i+base]+=win[i]*win[i]
    }
   }
  }
  for(const ch of x)for(let i=0;i<span;i++)ch[i]/=w[i];
  return x
 }
 async function predict(s,x,shape){
  const input=new ort.Tensor('float32',x,shape);
  const results=await s.run({[s.inputNames[0]]:input});
  const out=results[s.outputNames[0]],data=out.data;
  input.dispose();out.dispose();
  return data
 }
 async function demix(s,x){
  const data=zeros(2*block);
  data.set(x[0]);data.set(x[1],block);
  const y=await predict(s,data,[1,2,block]);
  if(y.length!==12*block)throw Error('乐器模型输出维度异常');
  return [3,0,4,1].map(j=>[0,1].map(c=>y.subarray((2*j+c)*block,(2*j+c+1)*block)))
 }
 async function backing(s,x,hq){
  const a=encode(x),shape=[1,4,bins,frames],y=await predict(s,a,shape);
  if(hq){
   for(let i=0;i<a.length;i++)a[i]=-a[i];
   const b=await predict(s,a,shape);
   for(let i=0;i<y.length;i++)y[i]=(y[i]-b[i])*.5
  }
  const out=decode(y);
  for(const ch of out)for(let i=0;i<span;i++)ch[i]*=1.065;
  return [out]
 }
 // Fade only at internal joins. Reflect at the true ends and normalize every overlap.
 async function overlap(x,size,qty,hq,run,notice){
  const n=x[0].length,pad=4096,length=n+2*pad;
  const count=Math.max(1,1+Math.ceil((length-size)/(size*(hq?.5:.75))));
  const out=Array.from({length:qty},()=>stereo(n)),w=zeros(n),part=stereo(size);
  for(let j=0;j<count;j++){
   const start=(count===1?Math.round((n-size)/2):Math.round(j*(length-size)/(count-1))-pad);
   for(let c=0;c<2;c++)for(let k=0;k<size;k++)part[c][k]=x[c][reflect(k+start,n)];
   notice(j,count);
   const rows=await run(part);
   for(let k=Math.max(0,-start);k<Math.min(size,n-start);k++){
    const i=k+start,weight=Math.min(k+1,size-k,size*.25);
    w[i]+=weight;
    for(let j=0;j<qty;j++)for(let c=0;c<2;c++)out[j][c][i]+=rows[j][c][k]*weight
   }
  }
  for(const row of out)for(const ch of row)for(let i=0;i<n;i++){
   ch[i]/=w[i];
   if(!Number.isFinite(ch[i]))throw Error('模型输出异常，请检查音频并重试')
  }
  return out
 }
 function compose(x,voices,choir,drums,guitar,bass){
  const n=x[0].length,other=stereo(n),lead=stereo(n);
  for(let c=0;c<2;c++)for(let i=0;i<n;i++){
   lead[c][i]=voices[c][i]-choir[c][i];
   // Fold piano and the reconstruction residual into "other". Unity gains null to the input.
   other[c][i]=x[c][i]-voices[c][i]-drums[c][i]-guitar[c][i]-bass[c][i]
  }
  return [lead,choir,drums,guitar,bass,other]
 }
 async function separate({files,input,hq}){
  const url=(i,type)=>URL.createObjectURL(new Blob([files[i]],{type}));
  importScripts(url(0,'text/javascript'));
  ort.env.wasm.numThreads=1;
  ort.env.wasm.wasmPaths={mjs:url(1,'text/javascript'),wasm:url(2,'application/wasm')};
  const options={executionProviders:['wasm'],graphOptimizationLevel:'disabled',enableCpuMemArena:false,enableMemPattern:false};
  const step=(name,base,share)=>(i,n)=>postMessage({title:name+'  ·  '+(i+1)+' / '+n,progress:base+share*i/n});
  postMessage({title:'正在载入乐器模型',progress:.01});
  const d=await ort.InferenceSession.create(files[3],options);
  files[3]=null;
  const [voices,drums,guitar,bass]=await overlap(input,block,4,hq,x=>demix(d,x),step('分离人声与乐器',.04,.52));
  await d.release();
  postMessage({title:'正在载入和声模型',progress:.56});
  const k=await ort.InferenceSession.create(files[4],options);
  const [choir]=await overlap(voices,span,1,hq,x=>backing(k,x,hq),step('分离主唱与和声',.59,.4));
  await k.release();
  const tracks=compose(input,voices,choir,drums,guitar,bass);
  postMessage({tracks},tracks.flat().map(ch=>ch.buffer))
 }
 if(typeof WorkerGlobalScope==='undefined')return {fft,encode,decode,overlap,compose,rate};
 self.onmessage=({data})=>separate(data).catch(err=>postMessage({error:String(err.message||err).slice(0,180)}))
}
