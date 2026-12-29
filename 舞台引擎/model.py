from pathlib import Path
import json, math, os, sys, time
import library as lib
from library import HOME,DATA,QA,ROOT
SAVES=DATA/'舞台工程'
OUTPUT=DATA/'视频导出'
AUTO=SAVES/'当前方案.json'
BASE=dict(base=100,master=100,beams=5,heads=3,width=100,spread=100,speed=100,tint=0,duck=1)
GROUPS=['lf','rf','lt','rt']
RIG=dict(rail=-1,length=100,number=0,x=0,y=0,level=100,width=100,angle=0,spread=100,mode=0,color=0,enabled=1,cycle=4,phase=0,blink=0,depth=70)
STAGE=dict(format=0,units=60,endFade=0,rail=0,mirror=1,magnet=1,fireZoom=100,fireX=0,fireY=0,fireDensity=100,fireTint=0,fireColor='#ffc46a',
  paper=100,paperCount=6,paperWidth=82,paperY=907,paperRadius=670,paperAngle=62,paperSec=1.6,
  paperDensity=70,paperShape=0,paperColors=3,paperC1='#60baff',paperC2='#ffffff',paperC3='#ffc56a',
  paperC4='#fb729d',paperC5='#80fbd2',paperC6='#bd99ff',
  cold=100,coldTint=0,coldColor='#ebf8ff',coldHeight=100,coldSpread=100,coldX=0,coldY=0,coldDensity=100,
  customGlow=0,glowColor='#529aff',colorA='#1367ff',colorB='#eff9ff',stickCustom=0,mix=28,mx=960,my=405,mr=291,moon=1,logo=1,badge='builtin',crownScale=100,mc='#418fff',custom=0,glow=100,ambient=100,stars=100,
  particles=100,crowd=100,swing=100,stick=100,fire=100,fireSec=32,back='stars',shift=0,legacy=0,
  mode=0,bpm=78,offset=0,cycle=4,blink=0,depth=70,backSpeed=100)
def default():
 return fresh('silent')
def fresh(key):
 meta=lib.get(key,['audio'])
 d=meta['duration']
 return check(dict(version=3,song=key,config=BASE,events=[],loop=[0,min(6,d)],pos=12 if key=='silent' else 0,
    stage=dict(STAGE,crownScale=70,legacy=0,bpm=meta['bpm'],mode=1)))
def normalize(data,base,ranges):
 out={}
 for k,d in base.items():
  v=data.get(k,d)
  if k=='back':lib.get(v,['stars','image','video'])
  elif k=='badge':
   if v!='builtin' and (not isinstance(v,str) or not lib.ID.fullmatch(v)):raise ValueError('无效的图标编号')
  elif isinstance(d,str):
   if not isinstance(v,str) or not lib.re.fullmatch('#[0-9A-Fa-f]{6}',v):raise ValueError('颜色不正确')
  else:v=num(v,*ranges.get(k,(0,1)))
  out[k]=v
 return out
def num(x,a,b):
 if not isinstance(x,(int,float)) or not math.isfinite(x) or x<a or x>b:raise ValueError('时间或参数越界')
 return x
def clip_window(raw,clean,low,high):
 # Seconds relative to the source. Only the visible start is moved on the timeline.
 if 'crop' not in raw:return
 left,right=raw['crop']
 left,right=round(num(left,low-.001,high+.001),3),round(num(right,low-.001,high+.001),3)
 if right<=left:raise ValueError('裁切区间为空')
 clean['crop']=[left,right]

def check(p):
 if not isinstance(p,dict) or p.get('version') not in (1,2,3) or len(p['events'])>1800:raise ValueError('方案格式无效或超过 1800 个灯点')
 song=p.get('song','silent')
 # A legacy bundled recording is no longer loaded. Keep its lighting times in a silent project.
 was_bundled=p['version']==1 or (isinstance(song,str) and song!='silent' and not lib.ID.fullmatch(song))
 if was_bundled:song='silent'
 meta=lib.get(song,['audio']);DUR=meta['duration']
 if song=='silent':
  fallback=lib.arrangement.DURATION if was_bundled and lib.arrangement else 180
  DUR=num(p.get('duration',fallback),1,3600)
 settings=normalize(p.get('stage',{}),dict(STAGE,endFade=int(p['version']<3),mirror=int(p['version']>=3),legacy=int(was_bundled and lib.arrangement is not None)),dict(paper=(0,150),paperCount=(1,8),paperWidth=(30,96),paperY=(730,980),
    paperRadius=(100,1100),paperAngle=(10,140),paperSec=(.1,30),paperDensity=(5,100),paperColors=(1,6),
    format=(0,5),units=(10,360),rail=(0,3),fireZoom=(20,220),fireX=(-700,700),fireY=(-450,600),fireDensity=(5,100),cold=(0,150),coldHeight=(15,200),coldSpread=(10,240),coldDensity=(5,100),coldX=(-700,700),coldY=(-800,120),mix=(0,100),mx=(0,1920),my=(0,1080),mr=(24,630),crownScale=(25,180),glow=(0,200),ambient=(0,150),stars=(0,160),particles=(0,160),crowd=(0,150),swing=(0,150),stick=(40,150),fire=(0,150),fireSec=(1,120),shift=(0,36000),mode=(0,2),bpm=(30,300),offset=(-3000,3000),cycle=(1,16),blink=(0,16),depth=(0,100),backSpeed=(0,250)))
 if lib.arrangement is None or song!='silent':settings['legacy']=0
 for key in ('paperCount','paperColors','paperShape'):
  if settings[key]!=int(settings[key]):raise ValueError('纸花参数无效')
  settings[key]=int(settings[key])
 fmt=int(settings['format'])
 if fmt!=settings['format']:raise ValueError('画幅参数无效')
 if fmt>=4:
  unit=18 if fmt==4 else 6
  if not 180<=unit*settings['units']<=2160 or int(settings['units'])!=settings['units']:raise ValueError('输出分辨率无效')
 rigs={k:normalize(p.get('rigs',{}).get(k,{}),RIG,dict(rail=(-1,3),length=(30,135),number=(0,8),x=(-1920,1920),y=(-1080,1080),level=(0,200),width=(30,200),angle=(-80,80),spread=(0,200),mode=(0,3),color=(0,4),cycle=(1,16),phase=(-180,180),blink=(-1,16),depth=(0,100))) for k in GROUPS}
 g=p['config']
 limits=dict(base=(0,180),master=(0,160),beams=(0,8),heads=(0,8),width=(30,180),spread=(0,180),speed=(0,180),tint=(0,3),duck=(0,1))
 cfg={k:int(num(g[k],*r)) for k,r in limits.items()}
 out=[];ids=set()
 for e in p['events']:
  if e['type'] not in ('flash','fan','repeat','chase','dark'):raise ValueError('未知灯效')
  a=dict(id=int(num(e['id'],1,999999999)),at=round(num(e['at'],0,round(DUR,3)),3),bank=int(num(e['bank'],1,15)),type=e['type'],mute=bool(e['mute']))
  if a['id'] in ids:raise ValueError('灯点编号重复')
  ids.add(a['id'])
  for k,lo,hi in [('power',0,100),('rise',0,3000),('hold',0,30000),('fade',0,5000),('count',1,32),('interval',180,3000)]:
   a[k]=int(num(e[k],lo,hi))
  if a['type']=='fan':a['bank']=15
  fan=a['type']=='fan'
  n=a['count']-1 if a['type'] in ('repeat','chase') else 0
  clip_window(e,a,-a['rise']/1000-(.42 if fan else 0),
    (n*a['interval']+a['hold']+a['fade'])/1000+(1.74 if fan else 0))
  out.append(a)
 a,b=p['loop']
 if num(b,0,DUR+.001)-num(a,0,DUR+.001)<.09:raise ValueError('循环区间太短')
 parts=[]
 raw=p.get('parts',[])
 if 'parts' not in p and p['version']<3:
  settings['cold']=settings['fire']
  raw=[dict(id=100001+i,kind=k,at=max(0,DUR-settings['fireSec']),dur=min(DUR,settings['fireSec'])) for i,k in enumerate(['fire','cold'])]
 if len(raw)>1800:raise ValueError('组件事件超过上限')
 for m in raw:
  key=int(num(m['id'],1,999999999))
  if key in ids or m['kind'] not in ('fire','cold','paper','stick'):raise ValueError('组件标识无效')
  ids.add(key)
  colors=normalize(m,dict(a='#1570ff',b='#f5faff'),{})
  parts.append(dict(id=key,kind=m['kind'],at=round(num(m['at'],0,DUR+.001),3),dur=num(m['dur'],0,3600),power=num(m.get('power',100),0,100),mute=bool(m.get('mute',False)),**colors))
  if m['kind']!='stick':clip_window(m,parts[-1],0,parts[-1]['dur']+(3 if m['kind']=='paper' else 0))
 markers=p.get('markers',[])
 if not isinstance(markers,list) or len(markers)>1000:raise ValueError('标记数量过多')
 marks=[dict(at=round(num(m['at'],0,DUR+.001),3),label=str(m.get('label',''))[:32]) for m in markers]
 return dict(version=3,markers=marks,parts=parts,song=song,duration=DUR,stage=settings,rigs=rigs,config=cfg,events=out,loop=[a,b],pos=num(p['pos'],0,DUR+.001))
def write(path,p):
 path.parent.mkdir(parents=True,exist_ok=True)
 tmp=path.with_suffix('.json.tmp')
 tmp.write_text(json.dumps(check(p),ensure_ascii=False,indent=1),encoding='utf-8')
 os.replace(tmp,path)
def read(path):
 return check(json.loads(path.read_text(encoding='utf-8-sig')))
def ease(x):
 return 0. if x<=0 else (1. if x>=1 else x*x*(3.-2*x))
class Show:
 def __init__(self,p):
  self.cfg=p['config']
  self.song=p['song'];self.duration=p['duration'];self.settings=p['stage'];self.rigs=p['rigs']
  self.beat=lib.rhythm(self.song)
  self.parts=sorted([m for m in p['parts'] if not m['mute']],key=lambda m:m['at'])
  u=int(self.settings['units'])
  self.outsize=[(1920,1080),(1440,1080),(1280,720),(960,720),(u*32,u*18),(u*8,u*6)][int(self.settings['format'])]
  self.width=1440 if self.outsize[0]*3==self.outsize[1]*4 else 1920
  self.sx=self.width/1920
  self.arrange()

  self.frames=math.ceil(self.duration*30-1.e-7)
  self.bins=[[] for i in range(int(self.duration)+2)]
  for e in p['events']:
   if e['mute']:continue
   kind=e['type']
   reps=e['count'] if kind in ('repeat','chase') else 1
   crop=e.get('crop')
   origin=e['at']-(crop[0] if crop else 0)
   window=(round(e['at'],3),round(origin+crop[1],3)) if crop else None
   for i in range(reps):
    at=round(origin+i*e['interval']/1000,6)
    mask=e['bank']
    if kind=='chase':
     choices=[mask&5,mask&10]
     if not all(choices):choices=[mask&3,mask&12]
     if all(choices):mask=choices[i%2]
    rise,hold,tail=[e[k]/1000 for k in ('rise','hold','fade')]
    # At least one full 30 fps frame, even at a timestamp between frames.
    hold=max(hold,1/30 if rise+hold+tail<.034 else 0)
    item=(at,mask,kind,e['power']*.01,rise,hold,tail,window)
    for j in range(max(0,int(at-rise-(.42 if kind=='fan' else 0))),min(len(self.bins),int(at+hold+tail+2.0)+1)):
     self.bins[j].append(item)
 def arrange(self):
  import numpy as np
  coords=np.zeros((32,2),'f')
  for i,k in enumerate(GROUPS):
   r=self.rigs[k];top=i>=2
   n=int(r['number'] or self.cfg['heads' if top else 'beams'])
   if n==0:continue
   u=np.arange(257)/256
   inner,outer=(.342,.766) if top else (.287,.807)
   v=(inner+outer)*.5+(outer-inner)*(u-.5)*r['length']*.01
   y=-.462+.032*(1.-v) if top else .37-.107*v*v
   rail=r['rail'] if r['rail']>=0 else self.settings['rail']
   if rail==1:y=u*0+(-.426 if top else .34)
   if rail==2:y=(-1 if top else 1)*(.37+.071*u)
   if rail==3:y=(-1 if top else 1)*(.423-.084*np.sin(np.pi*u))
   x=v*self.sx
   cum=np.r_[0.,np.cumsum(np.hypot(np.diff(x),np.diff(y)))]
   at=np.linspace(0,cum[-1],n) if n>1 else [cum[-1]/2]
   coords[8*i:8*i+n]=np.stack([np.interp(at,cum,x),np.interp(at,cum,y)],axis=1)
  self.coords=coords
 def values(self,t):
  gain=self.cfg['master']*.01
  lights=[0.]*4;dark=[0.]*4;hit=fan=0.
  for at,mask,kind,power,rise,hold,tail,window in self.bins[int(t)]:
   if window and not window[0]<=t<window[1]:continue
   dt=t-at
   v=power*ease(1+dt/max(.00001,rise))*ease(1-(dt-hold)/max(.00001,tail))
   if kind=='fan':
    # Full-sweep angle and burst are now tied to this editable cue.
    fan=max(fan,min(1.,power*gain)*ease((dt+rise+.42)/(.42+rise))*ease(1.-(dt-hold-tail)/1.74))
    hit=max(hit,min(1.,v*gain))
   if v<=0:continue
   target=dark if kind=='dark' else lights
   for k in range(4):
    if mask & (1<<k):target[k]=max(target[k],v)
  return tuple(min(1.,g*gain) for g in lights),tuple(1.-g for g in dark),hit,fan
 def set(self,shader,t):
  f,d,h,a=self.values(t);c=self.cfg
  shader['flash']=f;shader['bankGain']=d;shader['setFan']=a
  shader['desk']=(c['base']*.01,c['width']*.01,c['beams'],c['heads'])
  shader['design']=(c['spread']*.01,c['speed']*.01,c['tint'],c['duck'])
  g=self.settings
  shader['sphere']=((g['mx']-960)*self.sx/1080,(g['my']-540)/1080,g['mr']/1080)
  shader['orb']=(g['moon'],g['logo'],g['custom'],g['glow']*.01)
  # Preserve the scale stored by earlier v3 projects and user presets.
  shader['badgeScale']=g['crownScale']*.01
  shader['orbTint']=tuple(int(g['mc'][i:i+2],16)/255 for i in (1,3,5))
  key=g['glowColor'] if g['customGlow'] else g['mc']
  shader['lunarGlow']=tuple(int(key[i:i+2],16)/255 for i in (1,3,5))+(float(bool(g['customGlow'] or g['custom'])),)
  shader['tracks'].write(self.coords.tobytes())
  shader['backdrop']=(float(g['back']!='stars'),g['ambient']*.01)
  beat=(t-g['offset']*.001)*g['bpm']/60.
  origins=[];props=[];pan=[]
  for k in GROUPS:
   r=self.rigs[k];mode=r['mode']-1 if r['mode'] else g['mode']
   phase=r['phase']*math.pi/180
   period=r['cycle'] if r['mode'] else g['cycle']
   blink=r['blink'] if r['blink'] else g['blink']
   depth=r['depth'] if r['blink'] else g['depth']
   flicker=1.
   if blink>0:
    q=(beat/float(blink)+r['phase']/360)%1.
    flicker=1.-depth*.01*(1.-ease(1.-q/.43))
   origins.extend((r['x']*self.sx/1080,r['y']/1080,r['level']*.01*r['enabled']*flicker,r['width']*.01))
   props.extend((math.tan(math.radians(r['angle'])),r['spread']*.01,float(mode),r['color']))
   pan.append(math.sin(beat*2*math.pi/period+phase))
  shader['origin'].value=[origins[i:i+4] for i in range(0,16,4)]
  shader['props'].value=[props[i:i+4] for i in range(0,16,4)]
  shader['panBeat']=tuple(pan)
  shader['groupCount']=tuple(self.rigs[k]['number'] or c['beams' if k.endswith('f') else 'heads'] for k in GROUPS)
  return h

