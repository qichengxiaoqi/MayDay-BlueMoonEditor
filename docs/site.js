'use strict';
// Read only the public GitHub Traffic snapshot. Page loads do not increment it.
async function showRepoVisitors(){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),7000);
 try{
  const r=await fetch('https://raw.githubusercontent.com/qichengxiaoqi/MayDay-BlueMoonEditor/traffic/visitors.svg',{
   credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal
  });
  if(!r.ok)return;
  const match=/<title>仓库访客 · 14 天 · (\d+) 人 · 截至 (\d{4}-\d{2}-\d{2}) UTC<\/title>/.exec(await r.text());
  if(!match||!Number.isSafeInteger(Number(match[1])))return;
  const end=Date.parse(match[2]+'T00:00:00Z');
  if(!Number.isFinite(end))return;
  const shortDate=ms=>new Date(ms).toISOString().slice(5,10).replace('-','/');
  document.getElementById('audience').textContent=Number(match[1]).toLocaleString('zh-CN')+' 人';
  document.getElementById('windowEnd').textContent=shortDate(end-13*86400000)+' – '+shortDate(end);
  document.querySelector('.visitors').title='GitHub 仓库独立访客 · 截至 '+match[2]+' 的 14 天（UTC）';
 }catch{/* An unavailable snapshot must not turn into a zero. */}
 finally{clearTimeout(timeout)}
}
showRepoVisitors();
const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)];
const root=document.documentElement, hero=$('sky'), lab=$('stage'), film=$('player'), movie=film.querySelector('video');
const motion=matchMedia('(prefers-reduced-motion:reduce)'), narrow=matchMedia('(max-width:850px)');
const reveal=new IntersectionObserver(items=>items.forEach(item=>{
 if(item.isIntersecting){item.target.classList.add('in');reveal.unobserve(item.target)}
}),{rootMargin:'0px 0px -4%'});
all('.reveal').forEach(el=>reveal.observe(el));root.classList.add('js');
const shot=document.querySelector('.capture');
const capture=shot.querySelector('img');
capture.onerror=()=>{if(capture.getAttribute('src')!=='console.png')capture.src='console.png'};
let paused=motion.matches, visibleHero=true,visibleLab=false,needsPaint=true,playingFx=false;
let theme='blue',mix=0,seconds=0,previous=0,burstStart=0,fxTime=0,renderer;
const inView=new IntersectionObserver(entries=>{
 for(const e of entries){
  if(e.target===hero)visibleHero=e.isIntersecting;
  if(e.target===lab)visibleLab=e.isIntersecting;
 }
 needsPaint=true;wake()
});
inView.observe(hero);inView.observe(lab);

function scrollFx(){
 $('navbar').classList.toggle('scrolled',scrollY>34);
 if(motion.matches)return;
 const r=shot.getBoundingClientRect(), f=clamp((r.top/innerHeight-.08)*1.09,0,1);
 shot.style.setProperty('--tilt',f*15+'deg');shot.style.setProperty('--size',1-f*.11);
 document.querySelector('.intro').style.transform='translateY('+Math.min(60,scrollY*.10)+'px)';
}
window.addEventListener('scroll',scrollFx,{passive:true});scrollFx();

const main=structuredClone(stageSeed.blank), model=structuredClone(stageSeed.blank);
for(const scene of [main,model]){
 Object.assign(scene.stage,{custom:1,stickCustom:1,glow:109,mode:1,cycle:8,bpm:68,mix:19,stick:108,particles:70});
 Object.assign(scene.config,{base:78,heads:3,beams:4,width:108,spread:85,speed:58})
}
Object.assign(main.stage,{stars:95,glow:102,stick:122,crowd:93,ambient:77,particles:46});
Object.assign(main.config,{heads:2,beams:4,width:123,base:71,spread:90});
const palettes=[
 ['#186df8','#287eff','#c7eaff','#247bff'],
 ['#ff62b2','#ff389d','#ffcae8','#ff60ae']
];
function blend(a,b,t){
 if(!t)return a;if(t===1)return b;
 return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('')
}
function switches(value){
 theme=value;root.classList.toggle('pink',value==='pink');
 capture.src=capture.dataset[value];
 all('[data-tone]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tone===value)));
 all('a.go').forEach(a=>{const url=new URL(a.href);url.searchParams.set('tone',value);a.href=url.href});
 if(motion.matches||paused)mix=Number(value==='pink');
 needsPaint=true;wake()
}
all('button[data-tone]').forEach(b=>b.onclick=()=>switches(b.dataset.tone));
function stopMotion(stop){
 paused=stop;$('motion').classList.toggle('paused',stop);
 const text=stop?'播放动效':'暂停动效';
 $('motion').title=text;$('motion').setAttribute('aria-label',text);needsPaint=true;wake()
}
$('motion').onclick=()=>stopMotion(!paused);
motion.addEventListener('change',()=>stopMotion(motion.matches));
function effect(kind){
 model.parts=[{kind,at:1,power:100,dur:kind==='paper'?1.3:3.6,mute:false}];
 all('[data-effect]').forEach(b=>b.classList.toggle('on',b.dataset.effect===kind));
 fxTime=1.01;playingFx=true;burstStart=performance.now();needsPaint=true;wake()
}
all('[data-effect]').forEach(b=>b.onclick=()=>effect(b.dataset.effect));
all('[data-tab]').forEach(b=>b.onclick=()=>{
 all('[data-tab]').forEach(c=>{
  c.setAttribute('aria-pressed',String(c===b));$(c.dataset.tab).hidden=c!==b
 });
 if(b.dataset.tab==='fx'&&!paused)effect('paper');
 if(b.dataset.tab==='sticks')lab.classList.add('closeup');else lab.classList.remove('closeup');
 needsPaint=true;wake()
});
function update(){
 const g=model.stage,c=model.config;
 c.heads=c.beams=+$('count').value;c.spread=+$('swing').value;g.swing=+$('wave').value;g.mr=+$('radius').value;
 for(const [key,unit] of Object.entries({count:' 盏',swing:'%',wave:'%',radius:' px'}))
  document.querySelector('output[for='+key+']').value=$(key).value+unit;
 needsPaint=true;wake()
}
all('input[type=range]').forEach(i=>i.oninput=update);
$('reset').onclick=()=>{
 all('input[type=range]').forEach(i=>i.value=i.defaultValue);
 model.parts=[];playingFx=false;switches('blue');update();
 all('[data-effect]').forEach(b=>b.classList.remove('on'))
};
$('watch').onclick=()=>{
 film.showModal();movie.currentTime=0;movie.play().catch(()=>{});
};
function closeFilm(){movie.pause();film.close()}
$('close').onclick=closeFilm;
film.addEventListener('click',e=>{
 const r=film.getBoundingClientRect();
 if(e.target===film&&(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right))closeFilm()
});
film.addEventListener('close',()=>{movie.pause();wake()});
let requested=false;
function wake(){
 if(!renderer||requested||document.hidden||film.open||(!visibleHero&&!visibleLab))return;
 requested=true;requestAnimationFrame(frame)
}
function frame(now){
 requested=false;if(!renderer||film.open||document.hidden||(!visibleHero&&!visibleLab))return;
 const target=Number(theme==='pink'),animating=Math.abs(mix-target)>.001;
 if(!needsPaint&&paused&&!playingFx&&!animating)return;
 if(!needsPaint&&now-previous<32){wake();return}
 const dt=Math.min(.065,(now-previous)/1000);previous=now;needsPaint=false;
 if(!paused)seconds+=dt;
 mix=animating?mix+(target-mix)*(1-Math.exp(-dt*6.5)):target;
 const [mc,colorA,colorB,glowColor]=palettes[0].map((v,i)=>blend(v,palettes[1][i],mix));
 if(playingFx){
  fxTime=1+(now-burstStart)/1000;
  if(fxTime>=5.4){playingFx=false;model.parts=[];all('[data-effect]').forEach(b=>b.classList.remove('on'))}
 }
 function draw(canvas,p,sec,width){
  project=p;Object.assign(p.stage,{mc,colorA,colorB,customGlow:1,glowColor});
  renderer.draw(canvas,p,sec,width,width*9/16,0)
 }
 if(visibleHero){
  const mobile=narrow.matches;
  Object.assign(main.stage,{mx:mobile?960:1365,my:mobile?544:490,mr:mobile?266:316,crownScale:mobile?72:65});
  draw(hero,main,8+seconds*.72,mobile?1024:Math.min(1920,Math.max(1280,Math.ceil(hero.clientWidth/16)*16)));
  hero.classList.add('ready')
 }
 if(visibleLab)draw(lab,model,playingFx?fxTime:seconds+11,960);
 wake()
}
document.addEventListener('visibilitychange',wake);
window.addEventListener('resize',()=>{needsPaint=true;wake()});
stopMotion(paused);switches('blue');update();
createWebStage(stageSeed,new Map(),wake).then(engine=>{renderer=engine;wake()}).catch(()=>{
 document.querySelector('.live').textContent='请开启浏览器硬件加速';
 lab.style.background='center / cover url("console.png")';
 all('#playground input,#effects button,#motion').forEach(el=>el.disabled=true)
});
