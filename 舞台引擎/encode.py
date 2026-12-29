from model import *
sys.path.insert(0,str(HOME/'packages'))
import subprocess as sp
from scene import stage as st
def codec_options(mov):
 # Probe one tiny frame, because a build can list NVENC even on a machine
 # without a usable NVIDIA driver. Keep a CPU path for the H.264 encoder.
 gpu=['-c:v','h264_nvenc','-preset','p5','-profile:v','high','-rc','vbr','-bf','2','-cq','12' if mov else '16','-b:v','39M' if mov else '21M','-maxrate','57M' if mov else '35M','-bufsize','58M' if mov else '44M']
 if os.environ.get('STAGE_ENCODER')!='cpu':
  for preset,rate in [('p5','vbr'),('hq','vbr_hq')]:
   gpu[3]=preset
   gpu[7]=rate
   test=sp.run([lib.ffmpeg(),'-nostdin','-v','error','-f','lavfi','-i','color=size=320x180:rate=30','-frames:v','1',*gpu,'-f','null','-'],capture_output=True,creationflags=sp.CREATE_NO_WINDOW)
   if test.returncode==0:return gpu
 return ['-c:v','libx264','-preset','veryfast','-crf','15' if mov else '18','-profile:v','high']

def export(source,start,end,target):
 st.show=Show(read(source))
 FRAMES=st.show.frames;DUR=st.show.duration;MUSIC=None if st.show.song=='silent' else lib.locate(st.show.song,'audio')
 w,h=st.show.outsize
 a,b=round(start*30),min(FRAMES,round(end*30))
 if end>=DUR-.001:b=FRAMES
 if a>=b:raise ValueError('导出长度不足一帧')
 tmp=target.with_name(target.stem+'.rendering'+target.suffix)
 if target.exists() or tmp.exists():raise FileExistsError(target)
 mov=target.suffix=='.mov'
 args=[lib.ffmpeg(),'-nostdin','-hide_banner','-loglevel','error','-n','-f','rawvideo','-video_size',f'{st.show.width}x1080','-pix_fmt','rgb24','-framerate','30','-i','pipe:0']
 if MUSIC and a:args+=['-ss',str(a/30.)]
 if MUSIC and b<FRAMES:args+=['-t',str((b-a)/30)]
 if MUSIC:args+=['-i',str(MUSIC),'-map','0:v:0','-map','1:a:0']
 else:args+=['-map','0:v:0','-an']
 args+=['-vf',f'scale={w}:{h}:out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709']
 args+=codec_options(mov)+['-g','15' if mov else '60']
 if not MUSIC:pass
 elif mov:args+=['-c:a','pcm_s24le']
 else:args+=['-c:a','aac','-b:a','320k','-ar','48000']
 if (HOME/'moon.jpg').exists():args+=['-metadata','comment=Lunar surface: NASA GSFC / Arizona State University / LROC.']
 args+=['-movflags','+faststart',str(tmp)]
 cancel=source.with_suffix('.cancel')
 proc=sp.Popen(args,stdin=sp.PIPE,creationflags=sp.CREATE_NO_WINDOW)
 try:
  for i in range(a,b):
   if i%6==0 and cancel.exists():raise InterruptedError('已取消')
   proc.stdin.write(frame(i))
   if (i-a)%12==0 or i==b-1:print(i-a+1,b-a,flush=True)
  proc.stdin.close()
  if proc.wait()!=0:raise RuntimeError('视频编码失败')
  if cancel.exists():raise InterruptedError('已取消')
  target.parent.mkdir(exist_ok=True)
  tmp.rename(target)
 finally:
  if proc.poll() is None:proc.terminate();proc.wait()
  if tmp.exists():tmp.unlink()
  if cancel.exists():cancel.unlink()
def frame(i):
 b=st.stage(i/30.)
 if not st.show.settings["endFade"]:return b
 dim=max(0.,min(1.,i/min(26.4,st.show.duration*3.6),(st.show.duration-.025-i/30.)/min(.79,st.show.duration*.12)))
 if dim>=1.:return b
 import numpy as np
 return (np.frombuffer(b,np.uint8)*dim).astype(np.uint8).tobytes()
if __name__=='__main__':
 export(Path(sys.argv[1]),float(sys.argv[2]),float(sys.argv[3]),Path(sys.argv[4]))


