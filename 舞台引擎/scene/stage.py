from pathlib import Path
from model import Show,default,lib
from library import arrangement
import cv2
show=Show(default())
import numpy as np
import moderngl as gl
from PIL import Image
import time, math, sys, subprocess as sp, os
from math import pi,sin,cos
BASE=Path(__file__).parent
W,H=1920,1080
FPS=30

MX,MY,RADIUS=960.,405.,291.
ctx=gl.create_standalone_context(require=430)
F=ctx.simple_framebuffer((W,H),components=4)
F.use()
def src(name):
 return (BASE/name).read_text(encoding='utf-8-sig')
quad=ctx.buffer(np.array([[0,0],[1,0],[0,1],[1,1]],'f').tobytes())
full=ctx.program(vertex_shader='#version 430\nin vec2 a;out vec2 uv;void main(){uv=a;gl_Position=vec4(a*2.-1.,0.,1.);}',fragment_shader=src('sky.frag'))
sky=ctx.vertex_array(full,[(quad,'2f','a')])
if (BASE.parent/'moon.jpg').is_file():
 with Image.open(BASE.parent/'moon.jpg') as image:
  moon=ctx.texture(image.size,3,image.convert('RGB').tobytes())
else:
 from .lunar import albedo
 surface=albedo()
 moon=ctx.texture((surface.shape[1],surface.shape[0]),3,surface.tobytes())
 del surface
moon.build_mipmaps()
moon.use(0)
full['moon']=0
rng=np.random.default_rng(5525)
noise=ctx.texture((512,512),1,rng.integers(0,256,(512,512),dtype='u1').tobytes())
noise.filter=gl.LINEAR,gl.LINEAR
noise.use(1);full['noiseTex']=1
full['sphere']=(0.,MY/H-.5,RADIUS/H)
sprVert="""#version 430
in vec2 a;in vec4 pos;in vec4 rgba;in float theta;
out vec2 v;out vec4 tint;
void main(){v=a*2.-1.;tint=rgba; float c=cos(theta),s=sin(theta);vec2 dp=mat2(c,s,-s,c)*(pos.zw*v);
 gl_Position=vec4((pos.xy+dp)/vec2(960.,540.)-1.,0.,1.);}"""
sprite=ctx.program(vertex_shader=sprVert,fragment_shader=src('spark.frag'))
buf=ctx.buffer(reserve=9*4*100000,dynamic=True)
vao=ctx.vertex_array(sprite,[(quad,'2f','a'),(buf,'4f 4f 1f /i','pos','rgba','theta')])
fxKind=None
def rgb(h):return np.array([int(h[j:j+2],16) for j in (1,3,5)],'f')/255.
def draw(data,kind=0,group=0):
 if len(data):
  if fxKind is not None:
   g=show.settings;typ=fxKind
   data=data.copy()
   if g[typ+'Tint']:
    data[:,4:7]=rgb(g[typ+'Color'])*np.maximum(.72,data[:,4:7].max(axis=1,keepdims=True))
   data[:,0]=960+(data[:,0]-960+g[typ+'X'])*show.sx
   data[:,1]+=g[typ+'Y']
   if group and g['fireDensity']<100:
    n=len(data)//group
    ids=np.linspace(0,n-1,max(1,round(n*g['fireDensity']/100)),dtype=int)
    data=data.reshape(n,group,9)[ids].reshape(-1,9)
  sprite['kind']=float(kind)
  buf.write(np.ascontiguousarray(data,'f'))
  vao.render(gl.TRIANGLE_STRIP,instances=len(data))
def smooth(x):
 x=max(0.,min(1.,x));return x*x*(3.-2.*x)
def clip(x):return np.clip(x,0,1)
def make(n):return np.zeros((n,9),np.float32)

plate=ctx.texture((W,H),3)
plate.use(2)
full['plate']=2
rear=ctx.texture((W,H),3)
rearFB=ctx.framebuffer(color_attachments=[rear])
full['rearFire']=7
rear.use(7)
lastKey=None
cap=None
lastIndex=-1
def fitted(a):
 h,w=a.shape[:2];tw=show.width
 scale=max(tw/w,H/h)
 rw,rh=round(w*scale),round(h*scale)
 if (rw,rh)!=(w,h):a=cv2.resize(a,(rw,rh))
 y,x=(rh-H)//2,(rw-tw)//2
 pixels=cv2.cvtColor(a[y:y+H,x:x+tw],cv2.COLOR_BGR2RGB)
 plate.write(pixels,viewport=((W-tw)//2,0,tw,H))
# Use premultiplied RGBA before mipmap generation to avoid fringes on translucent edges.
badgeKey=None
badgeTexture=None
full['badgeTexture']=6
def set_badge(key):
 global badgeTexture,badgeKey
 if badgeKey==key:return
 if badgeTexture is not None:
  badgeTexture.release()
  badgeTexture=None
 full['badgeSize']=(0.,0.)
 badgeKey=key
 if key=='builtin':return
 try:
  lib.get(key,['badge'])
  with Image.open(lib.locate(key,'badge')) as mark:
   rgba=mark.convert('RGBa')
 except (ValueError,OSError):
  # A missing local asset must not prevent the rest of an old show from opening.
  return
 badgeTexture=ctx.texture(rgba.size,4,rgba.tobytes())
 badgeTexture.repeat_x=badgeTexture.repeat_y=False
 badgeTexture.build_mipmaps()
 badgeTexture.use(6)
 full['badgeSize']=tuple(v/max(rgba.size) for v in rgba.size)

def background(g,sec):
 global lastKey,cap,lastIndex
 key=g['back']
 if (key,show.width)!=lastKey:
  if cap is not None:cap.release();cap=None
  lastIndex=-1
  if key!='stars':
   if lib.get(key)['kind']=='image':
    data=cv2.imdecode(np.fromfile(lib.locate(key,'image'),np.uint8),1)
    fitted(data)
   else:
    cap=cv2.VideoCapture(str(lib.locate(key,'video')))
    if not cap.isOpened():raise RuntimeError('无法读取背景视频')
  lastKey=(key,show.width)
 if cap is not None:
  ix=round((sec*g['backSpeed']*.01+g['shift'])*30)%max(1,int(cap.get(7)))
  if ix==lastIndex:return
  if ix!=lastIndex+1:cap.set(1,ix)
  ok,frame=cap.read()
  if not ok:raise RuntimeError('读取视频帧失败')
  fitted(frame)
  lastIndex=ix
def scene(sec):
 global hit,wide,build,ride,ridge,t,force,house,beam,pulse,solo,finale,breath,twilight,gold,rose,aurora,nebula,dawn
 t=sec
 g=show.settings
 background(g,sec)
 set_badge(g['badge'])
 sprite['moonPos']=(960+(g['mx']-960)*show.sx,g['my'],g['mr'] if g['moon'] else -20)
 pulse=float(show.beat[min(len(show.beat)-1,round(t*FPS))]) if show.song!='silent' else .5

 hit=show.set(full,t)
 global amt,flow,fallSpeed
 if g['legacy']:
  (dawn,solo,twilight,finale,breath,force,house,beam,aurora,nebula,gold,rose,build,wide,ridge,ride,duck,amt,flow,fallSpeed)=arrangement.evaluate(t,pulse,hit,smooth)
  full['duck']=duck
  full['sweepClock']=(arrangement.EPOCH,arrangement.BPM/60.)
 else:
  full['sweepClock']=(g['offset']*.001,g['bpm']/60.)
  amt=.15+.12*pulse
  flow=0.
  fallSpeed=t*.032
  dawn=build=wide=ridge=1.
  house=.79+.14*pulse
  force=.66+.28*pulse
  beam=.78+.32*pulse
  ride=.75;solo=twilight=finale=gold=rose=0.
  breath=.45;aurora=.42;nebula=.85
  full['duck']=0.
 ctx.disable(gl.BLEND)
 for k in ('t','pulse','house','beam','force','nebula','aurora','gold','solo','finale','breath','twilight','build','ride','hit','wide','ridge'):
  full[k]=float(globals()[k])
 sky.render(gl.TRIANGLE_STRIP)
 ctx.enable(gl.BLEND)
 ctx.blend_func=gl.SRC_ALPHA,gl.ONE
# Stars drift at different depths. The geometry never crosses the moon or logo.
R=rng.random
N=6200
stars=make(N)
sx,sy,sz,phase=R((4,N))
stars[:,4:7]=np.array([[.46,.72,1.],[.92,.97,1.],[.31,.87,1.],[.83,.74,1.],[1.,.75,.47]])[rng.choice(5,N,p=[.33,.3,.15,.14,.08])]
K=21000
crowd=make(K)
cx,cy,cz,cp=R((4,K)).astype('f')
cx=cx-.5
cy=cy**1.23
sway=cp*40.
P=1660
paper=make(P)
dx,dy,dz,da=R((4,P))
paper[:,4:7]=np.array([[.38,.71,1.],[.82,.95,1.],[.3,.49,.97],[.7,.87,1.],[1.,.74,.42]])[rng.choice(5,P,p=[.36,.24,.17,.17,.06])]
def field():
 angle=.034*sin(t*.047)
 x=(sx-.5)*2240;y=(sy-.5)*1270
 stars[:,0]=MX+x*cos(angle)-y*sin(angle)+37*np.sin(.041*t+sz*5)
 stars[:,1]=540+y*cos(angle)+x*sin(angle)+36*np.cos(.044*t+sz*6)
 glow=.24+.76*np.sin(phase*53+t*(.39+sz*.93))**2
 stars[:,2]=stars[:,3]=(1.37+sz**6*5.7)*(.93+glow*.31)
 stars[:,7]=glow*(.43+sz*.63)*(.63+.29*twilight+.23*force)*clip((900.-stars[:,1])/170.)
 draw(stars)
 spark=stars[sz>.985].copy()
 spark[:,2:4]*=2.4;spark[:,7]*=.34
 draw(spark)
 # Thin, light-catching silver paper, concentrated at the sides of the stage.

 fall=(dy+fallSpeed*(.4+dz*.94))%1
 paper[:,0]=dx*2200-140+67*np.sin(t*.52+da*36)+14*np.sin(t*1.27+dz*18)
 paper[:,1]=fall*1360-160
 paper[:,2]=(.6+dz**5*4.6)*(.26+abs(np.cos(t*2.1+dx*10)))
 paper[:,3]=1.25+dz**6*5.4
 paper[:,8]=t*(.56+da)+dz*55+.54*np.sin(t*2+dz*18)
 paper[:,7]=amt*(.14+.78*np.sin(da*57+t*1.6)**2)*clip((1000.-paper[:,1])/370.)*clip((np.abs(paper[:,0]-MX)-130.)/500.)
 sprite['strength']=show.settings['particles']*.01
 draw(paper,1)
# Fixed stadium seats, independent shoulder pivots and articulated hands.
# The near rows subtend larger angles, with a readable grip and a bright end cap.
stickV="""#version 430
in vec2 a;
in vec4 anchor;
in vec4 illum;
in vec2 spin;
out vec2 loc;
out vec2 size;
out vec4 tone;
out float facing;
void main(){
 float w=anchor.z,l=anchor.w;
 float border=8.*w+3.;
 vec2 axis=vec2(sin(spin.x),-cos(spin.x));
 loc=vec2((2.*a.x-1.)*border,mix(-border,l+border,a.y));
 vec2 p=anchor.xy+axis*loc.y+vec2(-axis.y,axis.x)*loc.x;
 gl_Position=vec4(p/vec2(960.,540.)-1.,0.,1.);
 size=vec2(w,l);
 tone=illum;
 facing=spin.y;
}"""
rodProg=ctx.program(vertex_shader=stickV,fragment_shader=src('sticks.frag'))
dataRng=np.random.default_rng(552518)
rows=[]
# Audience depth is sampled from the far side of the stadium to the lens.
for n in range(44):
 j=n/43.
 l=3.5+9*j+24*j**4
 m=int(2170/(4.8+1.08*l))
 x=np.linspace(-1080,1080,m)+dataRng.uniform(-.44,.44,m)*(2160/m)
 y=970+119*j-143*(abs(x)/995.)**2*(1-.59*j)+dataRng.normal(0,6+9*j,m)
 length=l*dataRng.uniform(.7,1.2,m)
 rows.extend(zip(x+960,y,length,[j]*m))
for n,(m,l,y0) in enumerate([(53,45,1068),(38,64,1082),(23,87,1090)]):
 x=np.linspace(-1008,1008,m)+dataRng.uniform(-.36,.36,m)*2016/m
 y=y0+dataRng.uniform(-19,21,m)-32*(abs(x)/960.)**2
 length=l*dataRng.uniform(.90,1.08,m)
 rows.extend(zip(x+960,y,length,[1.+.21*(n+1)]*m))
anchors=np.array(rows,'f')
sx0,sy0,sl,depth=anchors.T.copy()
nrod=len(sl)
nearStart=nrod-(53+38+23)
sil=make(2*(nrod-nearStart))
rod=np.zeros((nrod,10),'f')
rodB=ctx.buffer(reserve=rod.nbytes,dynamic=True)
rods=ctx.vertex_array(rodProg,[(quad,'2f','a'),(rodB,'4f 4f 2f /i','anchor','illum','spin')])
r1,r2,r3,r4,r5,r6,r7,r8,r9,r10,r11,r12=dataRng.random((12,nrod),dtype=np.float32)
# Physical units: sl is the screen projection of a 29 cm forearm at each seat.
# A 25 cm baton has an 8 cm grip, and 17 cm of illuminated diffuser including rounded ends.
arm_cm, grip_cm, light_cm, radius_cm = 29., 8., 17., 1.13
pxcm=sl/arm_cm
tube=pxcm*(light_cm-2.*radius_cm)
physicalR=radius_cm*pxcm
thick=np.sqrt(physicalR**2+.43**2)
# The music gives every fan the same downbeat, with a small response spread per section.
phaseR=(r1-.5)*.34+.076*np.sin(9.*depth)+.049*np.cos(sx0*.019)
lag=(r10-.5)*.14
swingSize=.86+.27*r5
depthSize=.13+.19*r7
lean=(r9-.5)*.17
handheight=(r4-.5)*.145
# One fixed colour per light stick. White batons have a slight cool tint.
shades=np.array([[.007,.23,1.],[.015,.41,1.],[.069,.54,1.],[.87,.954,1.],[.98,.995,1.]],dtype='f')
shadeIndex=dataRng.choice(5,nrod,p=[.29,.33,.105,.165,.11])
baseTint=shades[shadeIndex]
isWhite=shadeIndex>=3
def pose(t,energy):
 # A turn on each quarter note at the active tempo. The forearm leads the wrist a fraction of a beat.
 cfg=show.settings
 g=((t-arrangement.EPOCH)*arrangement.BPM/60 if cfg['legacy'] and cfg['bpm']==arrangement.BPM and not cfg['offset'] else (t-cfg['offset']*.001)*cfg['bpm']/60.)*pi
 pos=g+phaseR+lag*np.cos(.43*t+r12*6.3)+.055*np.sin(t*.84+r2*6.)
 reach=np.cos(pos+.144)
 torque=np.cos(pos-.051)
 reach*=1.105-.105*reach*reach
 torque*=1.085-.085*torque*torque
 power=.68+.32*energy
 amplitude=swingSize*power*cfg["swing"]*.01
 shoulder=lean*.36+.40*amplitude*reach
 theta=lean+.711*amplitude*torque+.026*np.cos(.69*t+r6*10.)
 pitch=.115+depthSize*power*np.sin(pos+r8*4.14)
 elbowPitch=.65*pitch+.037*np.cos(pos*2+r3*6.)
 # The elbow traces a smaller arc as the upper arm rotates.
 ex=sx0+(.13*amplitude*reach)*sl
 ey=sy0+sl*(.526+handheight+.029*np.cos(2*pos+.50))
 ax=sl*np.cos(elbowPitch)*np.sin(shoulder)
 ay=-sl*np.cos(elbowPitch)*np.cos(shoulder)
 az=sl*np.sin(elbowPitch)
 # Grip is held at its midpoint, 4 cm below the diffuser.
 vx=np.cos(pitch)*np.sin(theta)
 vy=-np.cos(pitch)*np.cos(theta)
 vz=np.sin(pitch)
 offset=(grip_cm*.5+radius_cm)*pxcm
 near=1./1120.
 w=1./(1.-(az+offset*vz)*near)
 p=1./(1.-(az+(offset+tube)*vz)*near)
 ox=(ax+offset*vx)*w
 oy=(ay+offset*vy)*w
 dx=(ax+(offset+tube)*vx)*p-ox
 dy=(ay+(offset+tube)*vy)*p-oy
 rod[:,0]=ex+ox
 rod[:,1]=ey+oy
 rod[:,2]=thick*(p+w)*.5
 rod[:,3]=np.hypot(dx,dy)*cfg["stick"]*.01
 rod[:,8]=np.arctan2(dx,-dy)
 rod[:,9]=vz
def arena(dt=0.):
 pose(t+dt,force)
 bright=.17+.235*dawn+.372*force+.100*wide+.044*hit
 shimmer=np.cos(t*1.64+depth*2.16+6.28*r11)
 rod[:,4:7]=batonTint
 rod[:,7]=bright*(.80+.39*r6)*(.94+.056*shimmer)*(.94+.06*pulse)*(.72+.29*clip(depth))
 rod[:,7]*=batonPower*(1.+.36*clip((sl-8.)/26.))*(1.-.15*isWhite)
 rod[:,7]=np.minimum(rod[:,7],1.29)*show.settings["crowd"]*.01
 # Constant-length grip and illuminated body, drawn back-to-front with occlusion.
 ctx.blend_func=gl.ONE,gl.ONE_MINUS_SRC_ALPHA
 rodB.write(rod)
 rods.render(gl.TRIANGLE_STRIP,instances=nearStart)
 # Backlit grips and short forearm silhouettes follow the local wrist motion.
 near=rod[nearStart:]
 lengths=sl[nearStart:]
 u,v=near[:,0],near[:,1]
 arm_to_x=sx0[nearStart:]+.17*(u-sx0[nearStart:])
 arm_to_y=sy0[nearStart:]+.65*lengths
 rx=u-4.50*np.sin(near[:,8])*near[:,2]
 ry=v+4.50*np.cos(near[:,8])*near[:,2]
 ax=arm_to_x-rx
 ay=arm_to_y-ry
 arm=sil[::2];palm=sil[1::2]
 arm[:,0]=rx+.5*ax
 arm[:,1]=ry+.5*ay
 arm[:,2]=lengths*.151
 arm[:,3]=np.hypot(ax,ay)*.5+lengths*.040
 arm[:,4:7]=(.003,.009,.032)
 arm[:,7]=.86
 arm[:,8]=np.arctan2(-ax,ay)
 palm[:,0]=rx;palm[:,1]=ry
 palm[:,2]=lengths*.155
 palm[:,3]=lengths*.143
 palm[:,4:7]=(.003,.012,.036)
 palm[:,7]=.93
 palm[:,8]=near[:,8]
 ctx.blend_func=gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA
 draw(sil,1)
 ctx.blend_func=gl.ONE,gl.ONE_MINUS_SRC_ALPHA
 rodB.write(np.ascontiguousarray(near))
 rods.render(gl.TRIANGLE_STRIP,instances=len(near))
 ctx.blend_func=gl.SRC_ALPHA,gl.ONE




# Cascades of light, seen in perspective behind the disc.
srng=np.random.default_rng(200012)
n=3100
stream=make(n)
u0,u1,u2,u3=srng.random((4,n),dtype=np.float32)
hue=np.array([[.48,.72,1.],[.96,.98,1.],[.51,.86,1.],[.64,.55,1.]])
stream[:,4:7]=hue[srng.integers(0,len(hue),n)]
def warp():

  if flow<.002:return
  d=(u0+t*(.061+.145*u2))%1
  z=1./(1.057-d)
  rad=173.+122.*z
  phi=u1*2*pi+.015*t-.115*z
  stream[:,0]=MX+rad*np.cos(phi)
  stream[:,1]=MY+rad*np.sin(phi)
  stream[:,2]=.51+1.18*u2+.14*z
  stream[:,3]=1.5+.074*(.8+u2)*z*z*(1.+2.15*solo)
  stream[:,7]=flow*(.05+.89*u3**3)*clip(5.*d)*clip((1.-d)*3.3)*clip((864.-stream[:,1])/183.)
  stream[:,8]=phi-pi/2.-np.arctan(.115*(z+1.41))
  draw(stream,3)
  draw(stream[::12],0)
# High meteors are sparse before the arena fully lights up.
comets=[(5.3,1260,44,465,202),(12.7,715,-25,-511,353),(20.7,1710,65,-470,192),(26.1,1217,-42,493,327),(32.1,681,21,-596,253),(45.3,1824,-68,-329,301)]
def meteor():
 legacy=show.settings['legacy']
 for start,x0,y0,vx,vy in (arrangement.comets if legacy else comets):
  a=((t if legacy else t%56)-start)/1.74
  if not 0.<a<1.48:continue
  L=math.hypot(vx,vy)
  head=make(2)
  theta=math.atan2(vy,vx)-pi*.5
  xx=x0+a*vx;yy=y0+a*vy
  amp=smooth(a*5)*smooth((1-a)*4)
  head[0]=[xx,yy,20,20,.42,.80,1.,amp,theta]
  head[1]=[xx,yy,7,9,1.,1.,1.,amp,theta]
  draw(head)
  n=120
  p=make(n)
  q=np.linspace(.001,.421,n)
  p[:,0]=x0+(a-q)*vx;p[:,1]=y0+(a-q)*vy
  p[:,2]=1.+q*5;p[:,3]=.0035*L
  p[:,4:7]=[.49,.73,1.]
  p[:,7]=np.exp(-q*8.6)*clip((a-q)*6.)*clip((1.-a+q)*4.)*.54
  p[:,8]=theta
  draw(p,3)
# Pinpoints, shells, and glittering trailing embers. Integration is analytic with drag and gravity.
frng=np.random.default_rng(2355)
FIRE=[(240.93,326,331,183,0),(241.29,1594,327,193,0),
 (243.62,490,191,132,1),(244.03,1430,187,133,1),
 (246.52,226,258,212,2),(247.08,1720,311,190,2),
 (248.85,1489,443,143,1),(249.36,404,420,161,1),
 (251.00,292,234,220,0),(251.03,1628,213,223,0),
 (252.94,179,492,137,3),(253.12,1741,497,139,3),
 (253.40,481,203,181,1),(253.72,1439,212,181,1),
 (255.68,1585,352,231,2),(256.02,335,319,234,2),
 (257.63,130,204,173,0),(257.79,1790,212,177,0),
 (259.00,480,415,156,3),(259.38,1440,410,150,3),
 (260.56,261,298,258,1),(260.88,1659,310,249,1),
 (262.32,472,156,203,0),(262.38,1448,134,202,0),
 (263.26,208,487,182,0),(263.40,1712,481,187,0),
 (265.41,316,291,304,4),(265.41,1604,291,304,4),
 (266.16,146,172,141,2),(266.28,1774,175,141,2),
 (267.26,489,391,184,0),(267.26,1431,391,184,0),
 (268.54,220,368,219,4),(268.62,1700,370,219,4)]
palette=np.array([[.47,.78,1.],[1.,.577,.19],[.82,.81,1.],[.24,.62,1.],[1.,.592,.169]],'f')
class Shell:
 def __init__(self,start,bx,by,rad,style):
  self.start=start
  self.bx=bx;self.by=by
  self.fc=palette[style]
  self.drift=frng.uniform(-16.,16.)
  self.n=int(rad*.79)+24
  self.willow=style==4
  self.fade=3.23 if self.willow else 2.61
  n=self.n
  # Spherical samples distributed over successive rings at varying depth.
  z=frng.uniform(-1.,1.,n)
  a=np.arange(n)*2.399963+frng.normal(0.,.022,n)
  s=rad*1.26*np.sqrt(1.-z*z)*frng.uniform(.92,1.065,n)
  self.dx=(np.cos(a)*s)[:,None]
  self.dy=(np.sin(a)*s)[:,None]
  self.life=frng.uniform(.71,1.18,(n,1))*self.fade
  self.weight=frng.uniform(.6,1.14,(n,1))
  self.flare=frng.uniform(.0,6.28,(n,1))
  self.g=frng.uniform(23,32,(n,1)) if self.willow else frng.uniform(13.,19.,(n,1))
  self.steps=18 if self.willow else 12
  self.delay=np.linspace(0.,.81 if self.willow else .48,self.steps+1,dtype='f')[None,:]
  self.tail=make(n*self.steps)
  color=self.fc+frng.random((n,1))*(1-self.fc)*.28
  self.tail[:,4:7]=np.repeat(color,self.steps,axis=0)
  self.stars=make(n)
  self.stars[:,4:7]=color*.63+.37
  self.stars[:,2:4]=frng.uniform(4.1,8.,(n,1))
  self.bloom=make(3)
  self.bloom[:,:2]=(bx,by);self.bloom[:,4:7]=self.fc
  self.launch=make(50)
  self.launch[:,4:7]=np.array([1.,.75,.34])*.46+.54*self.fc
  self.launch[:,2]=np.linspace(2.51,.75,50)
  self.base=bx+(1 if bx<960 else -1)*frng.uniform(35,155)
  self.dur=frng.uniform(.86,1.27)
 def shoot(self,a):
  s=1+(a-np.arange(50)*.008)/self.dur
  h=1.48*s-.48*s**2
  b=self.launch
  b[:,0]=self.base+(self.bx-self.base)*s
  b[:,1]=912.+(self.by-912.)*h
  b[:,7]=np.exp(-np.arange(50)*.074)*clip(s*6)*clip((1-s)*45.)*.98
  vy=(self.by-912.)*(1.48-.96*s)
  vx=self.bx-self.base
  b[:,3]=np.hypot(vx,vy)*.005/self.dur+.8
  b[:,8]=np.arctan2(vy,vx)-pi*.5
  draw(b,3)
  if a<0:
   p=b[:1].copy()
   p[:,2:4]=18.;p[:,8]=0;p[:,7]=1.4*clip(s[0]*5.)
   draw(p)
 def paint(self):
  a=t-self.start
  if a < -self.dur or a>self.fade*1.19+.85:return
  if a<.41:self.shoot(a)
  if a<=0:return
  q=np.maximum(0.,a-self.delay)
  length=(1-np.exp(-1.075*q))/1.075
  x=self.bx+self.dx*length*show.settings["fireZoom"]*.01+.5*self.drift*q*q
  y=self.by+self.dy*length*show.settings["fireZoom"]*.01+self.g*q*q-9*q
  duration=clip(1.-q/self.life)
  flicker=.75+.25*np.cos(q*21+self.flare)
  light=duration**.72*flicker*self.weight*clip(q*12)
  b=self.tail
  b[:,0]=((x[:,:-1]+x[:,1:])*.5).ravel()
  b[:,1]=((y[:,:-1]+y[:,1:])*.5).ravel()
  dx=np.diff(x);dy=np.diff(y)
  b[:,2]=(self.weight*(.89+.98*np.exp(-self.delay[:,:-1]*5.))).ravel()
  b[:,3]=(.58*np.hypot(dx,dy)+.5).ravel()
  b[:,8]=(np.arctan2(dy,dx)-pi*.5).ravel()
  fade=np.exp(-self.delay[:,:-1]*(2.6 if self.willow else 4.7))
  b[:,7]=(light[:,:-1]*fade*(1.68 if self.willow else 1.43)*clip(q[:,1:]*13)).ravel()
  draw(b,3,self.steps)
  head=self.stars
  head[:,0]=x[:,0];head[:,1]=y[:,0]
  head[:,7]=light[:,0]*2.
  draw(head,0,1)
  flare=self.bloom
  flare[:,2:4]=[(70,70),(238+138*a,235+138*a),(195,4.4)]
  flare[:,7]=smooth(a/.083)*np.array([1.17*math.exp(-a*8),.33*math.exp(-a*1.7),.38*math.exp(-a*5)])
  draw(flare,2)
shells=[Shell(*args) for args in FIRE]
# Short fan-shaped jets underneath the closing shells
jets=[]
for start,span,length in [(240.83,1.84,.72),(252.98,1.55,.74),(265.49,4.92,1.05)]:
 for pair in [1,-1]:
  for k in range(3):
   n=int(510*span)
   birth=frng.uniform(0,span,n)+start+.14*k
   xx=MX+pair*(587+k*114)
   yy=956-26*k
   speed=frng.uniform(226,548,n)*length*(1+.09*k)
   angle=frng.normal((k-1)*.27,.145,n)
   vx=pair*speed*np.sin(angle)
   vy=speed*np.cos(angle)
   ttl=frng.uniform(.9,1.72,n)*length
   d=make(n)
   d[:,2]=frng.uniform(.91,2.7,n)
   d[:,4:7]=np.array([1.,.52,.21])+frng.random((n,1))*.35
   jets.append((xx,yy,birth,ttl,vx,vy,d))
def fountain():
 if t<240.:return
 for xx,yy,birth,ttl,vx,vy,d in jets:
  lag=t-birth
  ix=(lag>0.)&(lag<ttl)
  if not ix.any():continue
  g=show.settings
  ix &= np.arange(len(ix)) < len(ix)*g['coldDensity']*.01
  if not ix.any():continue
  b=d[ix];q=lag[ix]
  b[:,0]=xx+vx[ix]*(1.-np.exp(-q))*g['coldSpread']*.01
  b[:,1]=yy+(-vy[ix]*q+216*q*q)*g['coldHeight']*.01
  b[:,3]=np.maximum(1.5,np.abs(vy[ix]-432*q)*.019)
  b[:,8]=np.arctan2(432*q-vy[ix],vx[ix]*np.exp(-q))-pi*.5
  b[:,7]=(.59+.32*np.sin(q*13+birth[ix]*7))*clip(1.-q/ttl[ix])**.72*clip((yy-b[:,1]+10)/37)
  draw(b,3)
  spark=b[::6].copy()
  spark[:,2:4]=[7.2,7.2]
  draw(spark)
  flare=make(2)
  flare[:,:2]=xx,yy-15
  flare[:,2:4]=[(134,120),(62,57)]
  flare[:,4:7]=[1.,.57,.19]
  flare[:,7]=[.27,.51] if len(b)>280 else np.array([.27,.51])*len(b)/280.
  draw(flare,2)


# Sample the moving sticks around the frame time. Limit exposure to the bottom of the stage.
exposures=[]
for _ in range(3):
 tx=ctx.texture((W,H),4,dtype='f2')
 exposures.append((tx,ctx.framebuffer(color_attachments=[tx])))
mixP=ctx.program(vertex_shader="""#version 430
in vec2 a;void main(){gl_Position=vec4(a*2.-1.,0.,1.);}""",fragment_shader="""#version 430
out vec4 color;
uniform sampler2D t0,t1,t2;
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);
 color=.30*texelFetch(t0,p,0)+.40*texelFetch(t1,p,0)+.30*texelFetch(t2,p,0);
}""")
for k in range(3):mixP['t'+str(k)]=k+3
mixvao=ctx.vertex_array(mixP,[(quad,'2f','a')])
def band():
 for i,((tx,fb),dt) in enumerate(zip(exposures,(-.0051,0.,.0051))):
  fb.use()
  ctx.scissor=(0,690,W,H-690)
  fb.clear(0.,0.,0.,0.,viewport=(0,690,W,H-690))
  ctx.enable(gl.BLEND)
  arena(dt)
 F.use()
 ctx.scissor=(0,690,W,H-690)
 ctx.blend_func=gl.ONE,gl.ONE_MINUS_SRC_ALPHA
 for i,(tx,_) in enumerate(exposures):tx.use(i+3)
 mixvao.render(gl.TRIANGLE_STRIP)
 ctx.scissor=None
 ctx.blend_func=gl.SRC_ALPHA,gl.ONE


def paletteAt(sec):
 g=show.settings
 base=np.stack([rgb(g['colorA']),rgb(g['colorB'])])
 old=base;last=base;natural=0. if g['stickCustom'] else 1.
 start=-1;dur=0;power=oldPower=1.
 def fade(at):return 1. if dur<=0 else smooth((at-start)/dur)
 seen=False
 for cue in show.parts:
  if cue['at']>sec:break
  if cue['kind']!='stick':continue
  w=fade(cue['at']);natural*=1.-w if seen else 1.;old=(1-w)*old+w*last;oldPower=(1-w)*oldPower+w*power
  seen=True;last=np.stack([rgb(cue['a']),rgb(cue['b'])]);start=cue['at'];dur=cue['dur'];power=cue['power']*.01
 if not seen and not g['stickCustom']:return baseTint,1.
 u=fade(sec);mix=(1.-u)*old+u*last
 indices=(r11<g['mix']*.01).astype(int)
 tint=mix[indices]
 if natural and u<1.:tint=tint+(baseTint-base[indices])*(natural*(1.-u))
 return tint,oldPower+(power-oldPower)*u

def component_at(parts,typ,sec):
 for m in reversed(parts):
  if m['kind']!=typ or m['at']>sec:continue
  a,b=m.get('crop',(0,m['dur']+(3 if typ=='paper' else 0)))
  if sec<round(m['at']+b-a,6):return m,sec-round(m['at']-a,6)
 return None,0.

def paper_data(g,dt,duration,power,scale):
 # Absolute launch indices make jumps, loops, crops and offline frames deterministic.
 count=g['paperCount']
 rate=round(g['paperDensity']*.6)
 start=max(0,math.floor((dt-3)*rate))
 stop=min(math.ceil(duration*rate),math.floor(dt*rate)+1)
 if stop<=start:return make(0)
 nozzle,i=np.indices((count,stop-start)).reshape(2,-1)
 i+=start
 age=dt-i/rate
 def rand(k):
  v=((i*8+nozzle)*127+k*8191+713)%65521
  return ((v*v*31+v*719)%65521)/65521.
 angle=(rand(1)-.5)*g['paperAngle']*pi/180
 radius=g['paperRadius']*(.62+.48*rand(2))
 phase=rand(3)*2*pi
 lift=1-np.exp(-4.6*age)
 flutter=1-np.exp(-2*age)
 spread=(nozzle/max(1,count-1)-.5) if count>1 else 0.
 x0=960+spread*g['paperWidth']*19.2*scale
 x=x0+np.sin(angle)*radius*lift+flutter*(36*np.sin(phase+age*5)+age*(rand(4)-.5)*90)
 y=g['paperY']-np.cos(angle)*radius*lift+age*age*(91+42*rand(5))+flutter*16*np.sin(phase+age*6)
 flip=.22+.78*abs(np.cos(phase+age*(6+rand(6)*6)))
 size=4.6+rand(7)*4.3
 b=make(len(i))
 b[:,0]=x;b[:,1]=y
 b[:,2]=size*flip*(.82 if g['paperShape'] else .45)
 b[:,3]=size*(.82 if g['paperShape'] else 1.)
 b[:,8]=phase+age*(rand(8)-.5)*11
 palette=np.array([rgb(g['paperC'+str(j+1)]) for j in range(g['paperColors'])])
 b[:,4:7]=palette[(i+nozzle)%len(palette)]*(.71+.29*flip[:,None])*g['paper']*.01
 b[:,7]=clip((3.-age)*2.8)*power*.01
 return b

def stage(sec):
 global t,fxKind,batonTint,batonPower
 g=show.settings
 # Back to front: shells, stage, jets and paper, then the audience.
 active,dt=component_at(show.parts,'fire',sec)
 enabled=bool(active and g['fire'] and active['dur'])
 full['rearEnabled']=float(enabled)
 if enabled:
  rearFB.use();rearFB.clear()
  ctx.enable(gl.BLEND);ctx.blend_func=gl.SRC_ALPHA,gl.ONE
  span=active['dur'];fxKind='fire'
  sprite['front']=1.
  sprite['strength']=g['fire']*.01*active['power']*.01*smooth((span-dt)/.24)
  t=240.115+dt*32/span if g['legacy'] and span>=16 else 240.75+(dt*1.25)%28.8
  for e in shells:e.paint()
  F.use();rear.use(7)
 fxKind=None
 sprite['front']=0.
 scene(sec)
 sprite['strength']=g['stars']*.01
 field()
 if g['particles']:
  meteor()
  if g['legacy']:warp()
 active,dt=component_at(show.parts,'cold',sec)
 if active and g['cold']:
  fxKind='cold';span=active['dur']
  sprite['front']=1.
  sprite['strength']=g['cold']*.01*active['power']*.01*smooth((span-dt)/.24)
  if g['legacy'] and span>=16:
   t=240.115+dt*32/span
   fountain()
  else:
   stamp=dt%4.92;t=265.50+stamp
   fountain()
   if dt>=4.92 and stamp<2.2:
    t+=4.92
    fountain()
  t=sec
 fxKind=None
 sprite['strength']=1.
 active,dt=component_at(show.parts,'paper',sec)
 if active and g['paper']:
  ctx.blend_func=gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA
  draw(paper_data(g,dt,active['dur'],active['power'],show.sx),5+g['paperShape'])
  ctx.blend_func=gl.SRC_ALPHA,gl.ONE
 if g['crowd']:
  batonTint,batonPower=paletteAt(sec)
  band()
 return F.read(viewport=((1920-show.width)//2,0,show.width,H),components=3,alignment=1)
