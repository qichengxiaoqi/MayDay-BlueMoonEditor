"""Project-local, ID-based media store. Preserve proportions on import and crop per show."""
from pathlib import Path
import json, math, re, subprocess as sp, tempfile, uuid, wave, sys, os, functools
import numpy as np
import shutil
HOME=Path(__file__).resolve().parent
QA='--qa' in sys.argv
ROOT=HOME.parent
DATA=HOME/'test-session' if QA else ROOT
ASSETS=DATA/'素材库'
ID=re.compile(r'[a-f0-9]{32}')
# Optional private cue curves for reading old projects. Never add them to the music library.
if (HOME/'presets/arrangement.py').is_file():
 from presets import arrangement
else:
 arrangement=None

@functools.lru_cache(maxsize=1)
def ffmpeg():
 local=HOME/'ffmpeg.exe'
 if local.is_file():return str(local)
 try:
  import imageio_ffmpeg
  return imageio_ffmpeg.get_ffmpeg_exe()
 except (ImportError,RuntimeError):
  exe=shutil.which('ffmpeg')
  if exe:return exe
  raise RuntimeError('未找到 FFmpeg，请安装 requirements.txt 中的依赖。')
SILENT=dict(id='silent',kind='audio',duration=180.,title='无音乐舞台',bpm=120)
def get(key,kind=None):
 if key=='silent':row=SILENT
 elif key=='stars':row=dict(id='stars',kind='stars',title='星空')
 elif isinstance(key,str) and ID.fullmatch(key):
  try:row=json.loads((ASSETS/key/'info.json').read_text(encoding='utf-8'))
  except Exception:raise ValueError('找不到素材，请检查素材库文件夹')
 else:raise ValueError('无效素材编号')
 if kind and row['kind'] not in kind:raise ValueError('素材类型不匹配')
 return row
def locate(key,which):
 if not ID.fullmatch(key):raise ValueError('无效素材')
 return ASSETS/key/({'audio':'song.wav','wave':'wave.bin','beat':'sound.npy','video':'video.mp4','image':'image.png','badge':'badge.png'}[which])
def inventory():
 out=[]
 for f in ASSETS.glob('*/info.json'):
  try:
   row=get(f.parent.name)
   if row['kind']=='badge' and not (f.parent/'badge.png').is_file():continue
   out.append(row)
  except ValueError:pass
 return sorted(out,key=lambda x:x['title'].lower())
def analyze(folder):
 path=folder/'song.wav'
 with wave.open(str(path),'rb') as w:
  dur=w.getnframes()/w.getframerate()
  if dur<.35:raise ValueError('音频过短，至少需要 0.35 秒')
 x=np.frombuffer(sp.check_output([ffmpeg(),'-v','error','-nostdin','-i',str(path),'-ac','1','-ar','12000','-f','f32le','pipe:1'],creationflags=sp.CREATE_NO_WINDOW),np.float32)
 env=np.max(abs(x[:len(x)//120*120].reshape(-1,120)),axis=1)
 np.minimum(255,env/max(1.e-5,np.percentile(env,99.6))*255).astype('uint8').tofile(folder/'wave.bin')
 diff=np.maximum(0,np.diff(env,prepend=0))
 z=diff[:18000].astype('d');z-=z.mean()
 n=max(512,1<<(2*len(z)).bit_length())
 ac=np.fft.irfft(abs(np.fft.rfft(z,n))**2,n);lags=np.arange(32,101)
 idx=np.argmax((ac[lags]+.45*ac[2*lags]+.22*ac[3*lags])*np.exp(-.15*np.log(lags/53)**2))
 lag=int(lags[idx])
 bpm=round(6000/lag,1) if dur>=6 and ac[0]>.00001 else 120
 a=np.interp(np.arange(math.ceil(dur*30))/30,np.arange(len(env))*.01,diff+.4*env)
 np.save(folder/'sound.npy',np.clip(a/max(1e-5,np.percentile(a,97)),0,1)[None,:])
 return dict(duration=dur,bpm=bpm)
def ingest_badge(path,filename):
 from PIL import Image, ImageOps, UnidentifiedImageError
 if Path(filename).suffix.lower() not in ('.png','.webp'):
  raise ValueError('请上传透明底的 PNG 或 WebP 图标。')
 try:
  with Image.open(path,formats=('PNG','WEBP')) as src:
   if getattr(src,'is_animated',False):raise ValueError('图标只支持静态 PNG 或 WebP。')
   if src.width*src.height>24_000_000 or max(src.size)>16384:
    raise ValueError('图标过大，请使用 2400 万像素以内的图片。')
   image=ImageOps.exif_transpose(src).convert('RGBA')
 except (UnidentifiedImageError,OSError,Image.DecompressionBombError) as err:
  raise ValueError('无法读取图标，请检查 PNG 或 WebP 文件。') from err
 lo,hi=image.getchannel('A').getextrema()
 if not hi:raise ValueError('整张图都是透明的，请换一张图标。')
 if lo==255:raise ValueError('未检测到透明区域，请导出透明底 PNG 或 WebP 后再上传。')
 image.thumbnail((2048,2048),Image.Resampling.LANCZOS)
 folder=path.parent
 image.save(folder/'badge.png',format='PNG')
 row=dict(kind='badge',id=uuid.uuid4().hex,title=Path(filename).name[:100],
          width=image.width,height=image.height)
 (folder/'info.json').write_text(json.dumps(row,ensure_ascii=False),encoding='utf-8')
 path.unlink()
 folder.rename(ASSETS/row['id'])
 return row

def ingest(path,filename,kind):
 if kind=='badge':return ingest_badge(path,filename)
 folder=path.parent
 ext=Path(filename).suffix.lower()
 if kind=='audio' and ext not in ('.mp3','.wav','.flac','.m4a'):raise ValueError('请选用 MP3、WAV、FLAC 或 M4A')
 if kind=='bg':
  if ext in ('.jpg','.jpeg','.png','.webp','.bmp'):kind='image'
  elif ext in ('.mp4','.mov','.webm','.mkv','.m4v'):kind='video'
  else:raise ValueError('背景支持 JPG、PNG、WebP、MP4、MOV 或 WebM')
 if kind not in ('audio','image','video'):raise ValueError('请选择有效文件')
 cmd=[ffmpeg(),'-nostdin','-v','error','-xerror','-protocol_whitelist','file,pipe','-i',str(path)]
 if kind=='audio':cmd+=['-map','0:a:0','-vn','-c:a','pcm_s24le','-ac','2','-ar','48000',str(folder/'song.wav')]
 else:
  cmd+=['-an','-map','0:v:0','-vf','scale=1920:1080:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1']
  if kind=='image':cmd+=['-frames:v','1',str(folder/'image.png')]
  else:cmd+=['-r','30','-pix_fmt','yuv420p','-g','15','-c:v','libx264','-preset','veryfast','-crf','16',str(folder/'video.mp4')]
 rc=sp.run(cmd,stderr=sp.PIPE,creationflags=sp.CREATE_NO_WINDOW)
 if rc.returncode:raise ValueError('无法解码这个文件，请检查格式、文件完整性及磁盘空间')
 row=dict(kind=kind,id=uuid.uuid4().hex,title=Path(filename).stem[:96])
 if kind=='audio':row.update(analyze(folder))
 else:
  import cv2
  f=folder/('video.mp4' if kind=='video' else 'image.png')
  if kind=='video':
   cap=cv2.VideoCapture(str(f));ok,_=cap.read();row['frames']=int(cap.get(7));cap.release()
   if not ok or not row['frames']:raise ValueError('视频无法读取')
  elif not f.exists():raise ValueError('图片无法读取')
 path.unlink()
 (folder/'info.json').write_text(json.dumps(row,ensure_ascii=False),encoding='utf-8')
 folder.rename(ASSETS/row['id'])
 return row
@functools.lru_cache(maxsize=4)
def rhythm(key):
 if key=='silent':return np.zeros(1)
 b=np.load(locate(key,'beat'))[0]
 return np.convolve(b,np.hanning(11)/5,'same')

