// Deterministic DSP and source selection tests. No model or music downloads.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({URL,Blob,console});
const load=file=>vm.runInContext(fs.readFileSync(path.join(__dirname,'../舞台引擎',file+'.js'),'utf8'),ctx);
for(const f of ['separator','stemfiles','mixer'])load(f);
const {fft,encode,decode,overlap,compose}=ctx.stemEngine();
const files=vm.runInContext('stemFiles',ctx);
const stereo=(n,f)=>[0,1].map(c=>Float32Array.from({length:n},(_,i)=>f(i,c)));
const maxDiff=(a,b)=>a.reduce((v,x,i)=>Math.max(v,Math.abs(x-b[i])),0);
(async()=>{
 assert.equal(files.data.length,5);
 assert.equal(files.data.reduce((n,f)=>n+f.bytes,0),204142644);
 for(const f of files.data){
  assert.match(f.hash,/^[0-9a-f]{64}$/);
  assert.deepEqual([...files.urls(f,{source:'auto'})],[f.cn,f.direct]);
  assert.equal(files.urls(f,{source:'custom',base:'https://example.org/audio'})[0],'https://example.org/audio/'+f.name);
  assert.throws(()=>files.base('http://example.org/'));
  assert.throws(()=>files.base('https://example.org/?q=0'))
 }
 const x=Float32Array.from({length:5120},(_,i)=>Math.sin(i*.017)+Math.cos(i*.3)),saved=x.slice(),y=new Float32Array(5120);
 fft(x,y);fft(x,y,true);assert.ok(maxDiff(x,saved)<.00001);
 const a=stereo(255*1024,(i,c)=>.35*Math.cos(2*Math.PI*i*(c+10)/64));
 const b=decode(encode(a));
 for(let c=0;c<2;c++)assert.ok(maxDiff(b[c].slice(5120,-5120),a[c].slice(5120,-5120))<.00001);
 for(const n of [3000,15500,16400,65535])for(const hq of [true,false]){
  const input=stereo(n,(i,c)=>Math.cos(i*.1+c));
  const [result]=await overlap(input,16384,1,hq,async z=>[z],()=>{});
  for(let i=0;i<2;i++)assert.ok(maxDiff(input[i],result[i])<1e-6)
 }
 const stem=v=>stereo(101,(i,c)=>c?-v:v);
 const mix=compose(stem(.7),stem(.3),stem(.1),stem(.1),stem(.1),stem(.1));
 const check=async(g,target)=>{
  const wav=ctx.mixWav(mix,g),v=new DataView(await wav.blob.arrayBuffer());
  assert.equal(v.getUint16(34,true),24);assert.equal(v.getUint32(24,true),44100);
  assert.equal(v.byteLength,44+101*6);
  const sample=i=>(v.getUint16(i,true)+(v.getInt8(i+2)<<16))/8388607;
  assert.ok(Math.abs(sample(44)-target)<1e-6&&Math.abs(sample(47)+target)<1e-6)
 };
 await check([1,1,1,1,1,1],.7);
 await check([0,1,1,1,1,1],.5);
 await check([.15,1,1,1,1,1],.53);
 await check([0,0,1,1,1,1],.4);
 await check([2,2,2,2,2,2],.999);
 assert.throws(()=>ctx.mixWav(mix,[0,0,0,0,0,0]));
 console.log('PASS: sources, FFT, MDX stereo planes, short and overlapped clips, unity, lead, backing, 15%, clipping and WAV')
})().catch(err=>{console.error(err);process.exitCode=1})
