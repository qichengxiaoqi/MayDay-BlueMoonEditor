from model import *
from presets.demo import LOOKS, demo, apply_look
BUILTIN={f'内置_{name}.json':name for name in LOOKS}
DEMO='示例_星潮 · 24 秒静音演示.json'
sys.path.insert(0,str(HOME/'packages'))
import asyncio, secrets, subprocess as sp, webbrowser, traceback, socket, datetime, re
from aiohttp import web
from contextlib import suppress
import numpy as np
import cv2
import logging
logging.basicConfig(handlers=[logging.FileHandler(HOME/('qa.log' if QA else '运行日志.txt'),encoding='utf-8',delay=True)],level=logging.ERROR)
ID=secrets.token_urlsafe(21)
BASEURL='/'+ID+'/'
status=dict(state='idle')
active=0
cancel=None
def timestamp():
 return datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'-'+secrets.token_hex(2)
def available():
 return [DEMO]+[p.name for p in sorted(SAVES.glob('方案_*.json'),key=lambda p:p.stat().st_mtime,reverse=True)]
async def do_job(src,dst,l,r):
 global status,cancel
 cancel=src.with_suffix('.cancel')
 try:
  with (HOME/'最近一次导出.log').open('wb') as err:
   proc=await asyncio.create_subprocess_exec(sys.executable,'-u',str(HOME/'encode.py'),str(src),str(l),str(r),str(dst),*(["--qa"] if QA else []),cwd=HOME,stdout=asyncio.subprocess.PIPE,stderr=err,creationflags=sp.CREATE_NO_WINDOW)
   async for line in proc.stdout:
    bits=line.strip().split()
    if len(bits)==2 and all(x.isdigit() for x in bits):
     i,n=map(int,bits)
     status.update(value=min(.997,i/n),frame=i,total=n)
   rc=await proc.wait()
  if status['state']=='stopping':status=dict(state='cancelled')
  elif rc or not dst.exists():status=dict(state='error',error='编码未完成，请检查磁盘空间或查看程序目录中的导出日志')
  else:status=dict(state='done',value=1,name=dst.name)
 except Exception:
  logging.exception('导出');status=dict(state='error',error='无法启动编码器')
 finally:
  cancel=None
  with suppress(OSError):src.unlink()
def busy():return status['state'] in ('running','stopping')
async def command(req):
 global status
 try:
  name=req.match_info['name']
  if name=='init':
   msg=''
   try:p=read(AUTO) if AUTO.exists() else default()
   except Exception:
    AUTO.rename(SAVES/('待检查_'+timestamp()+'.json'))
    p=default();msg='原方案读取失败，已单独保存，暂时打开默认方案'
   return web.json_response(dict(current=p,original=default(),files=available(),library=lib.inventory(),alert=msg,job=status))
  if name=='library':return web.json_response(lib.inventory())
  if name=='import' and req.method=='POST':
   import tempfile,shutil
   kind=req.query.get('kind','')
   if kind not in ('audio','bg','badge'):raise ValueError('未知类型')
   folder=Path(tempfile.mkdtemp(dir=lib.ASSETS,prefix='import-'))
   try:
    path=folder/'input.bin'
    with path.open('wb') as file:
     async for block in req.content.iter_chunked(524288):
      if kind=='badge' and file.tell()+len(block)>16*1024*1024:raise ValueError('图标文件不能超过 16 MB。')
      file.write(block)
    media=await asyncio.to_thread(lib.ingest,path,req.query['file'],kind)
    return web.json_response(media)
   finally:
    if folder.exists():
     # No recursive deletion. Only files from this temporary decoder job.
     for tmp in folder.iterdir():
      if tmp.is_file():tmp.unlink()
     folder.rmdir()
  if name=='status':return web.json_response(status)
  if name=='params':return web.json_response([*BUILTIN]+[p.name for p in sorted(SAVES.glob('参数_*.json'),key=lambda p:p.stat().st_mtime,reverse=True)])
  if name=='files':return web.json_response(available())
  if req.method!='POST':raise ValueError('请求错误')
  data=await req.json()
  if name=='validate':return web.json_response(check(data['show']))
  if name=='preset':
   p=check(data['show'])
   label=re.sub('[^0-9a-zA-Z一-龥_-]','',str(data.get('label','')))[:32]
   dest=SAVES/('参数_'+(label+'_' if label else '')+timestamp()+'.json')
   dest.write_text(json.dumps({k:p[k] for k in ['stage','rigs','config']},ensure_ascii=False,indent=1),encoding='utf-8')
   return web.json_response(dict(ok=True))
  if name=='apply':
   name=data.get('name','')
   if name in BUILTIN:return web.json_response(check(apply_look(default(),BUILTIN[name])))
   if not name in [f.name for f in SAVES.glob('参数_*.json')]:raise ValueError('找不到这个预设')
   params=json.loads((SAVES/name).read_text(encoding='utf-8'))
   p=default()
   for k in ['stage','rigs','config']:p[k]=params[k]
   return web.json_response(check(p))
  if name=='new':return web.json_response(default())
  if name=='fresh':return web.json_response(fresh(data['id']))
  if name=='open':
   os.startfile(str(OUTPUT if data.get('kind')=='output' else SAVES))
  elif name=='save':
   p=check(data['show'])
   write(AUTO,p)
   if data.get('copy'):
    label=re.sub('[^0-9a-zA-Z一-龥_-]','',str(data.get('label','')))[:32]
    path=SAVES/('方案_'+(label+'_' if label else '')+timestamp()+'.json')
    write(path,p)
    return web.json_response(dict(file=path.name))
  elif name=='load':
   filename=data.get('file')
   if filename==DEMO:return web.json_response(check(demo(default())))
   if filename not in available():raise ValueError('找不到这个方案')
   return web.json_response(read(SAVES/filename))
  elif name=='export':
   if busy():raise ValueError('另一个视频正在导出')
   p=check(data['show'])
   l,r=p['loop'] if data.get('part') else (0,p['duration'])
   kind='mov' if data.get('format')=='mov' else 'mp4'
   key=timestamp()
   title=re.sub('[^0-9a-zA-Z一-龥_-]','',lib.get(p['song'])['title'])[:38] or '舞台'
   path=OUTPUT/(title+'_'+('试灯片段_' if data.get('part') else '舞台全片_')+key+'.'+kind)
   snap=HOME/('export_'+key+'.json')
   write(snap,p)
   status=dict(state='running',value=0,name=path.name)
   asyncio.create_task(do_job(snap,path,l,r))
  elif name=='stop':
   if busy() and cancel:
    status.update(state='stopping')
    cancel.touch()
  else:raise ValueError('未知操作')
  return web.json_response(dict(ok=True))
 except Exception as e:
  logging.exception('请求失败')
  return web.json_response(dict(error=str(e) or '参数错误'),status=400)
async def preview(req):
 global active
 ws=web.WebSocketResponse(heartbeat=35,max_msg_size=1500000)
 await ws.prepare(req)
 active+=1
 try:
  from encode import frame,st
  show=Show(default())
  async for msg in ws:
   if msg.type!=web.WSMsgType.TEXT:break
   try:
    d=json.loads(msg.data)
    if 'show' in d:show=Show(check(d['show']))
    st.show=show
    i=max(0,min(show.frames-1,int(d['frame'])))
    im=np.frombuffer(frame(i),np.uint8).reshape(1080,show.width,3)
    small=cv2.resize(im,(round(show.width*576/1080),576),interpolation=cv2.INTER_LINEAR)
    jpg=cv2.imencode('.jpg',small[:,:,::-1],[cv2.IMWRITE_JPEG_QUALITY,89])[1]
    await ws.send_bytes(jpg.tobytes())
   except Exception as e:
    logging.exception('预览')
    await ws.send_json(dict(error=str(e)))
 finally:active-=1
 return ws
async def static(req):
 f=req.match_info.get('file') or 'index.html'
 if f in ['song.wav','wave.bin']:
  key=req.query.get('id','')
  lib.get(key,['audio'])
  path=lib.locate(key,'audio' if f=='song.wav' else 'wave')
 elif f in ['index.html','app.js','ui.css','studio.js','studio.css','tools.js','tools.css','clips.js','timeline.js','timeline.css','five.svg','separator.js','stemfiles.js','mixer.js','mixer.css']:path=HOME/f
 else:raise web.HTTPNotFound()
 return web.FileResponse(path,headers={'Cache-Control':'no-store'})
def launch(url):
 for k,rel in [('ProgramFiles(x86)','Microsoft/Edge/Application/msedge.exe'),('ProgramFiles','Google/Chrome/Application/chrome.exe')]:
  path=Path(os.environ.get(k,''))/rel
  if path.exists():
   sp.Popen([str(path),'--app='+url,'--window-size=1540,940','--no-first-run'])
   return
 webbrowser.open(url)
async def main():
 global active
 import encode
 def on_error(loop,context):
  if not isinstance(context.get('exception'),ConnectionResetError):loop.default_exception_handler(context)
 asyncio.get_running_loop().set_exception_handler(on_error)
 encode.frame(120)
 for d in [SAVES,OUTPUT,lib.ASSETS]:d.mkdir(parents=True,exist_ok=True)
 @web.middleware
 async def limit(req,handler):
  if req.host!=address or req.headers.get('Origin','http://'+address)!='http://'+address:raise web.HTTPForbidden()
  return await handler(req)
 srv=web.Application(client_max_size=1500000,middlewares=[limit])
 srv.router.add_get(BASEURL,static)
 srv.router.add_get(BASEURL+'live',preview)
 srv.router.add_route('*',BASEURL+'api/{name}',command)
 srv.router.add_get(BASEURL+'{file}',static)
 runner=web.AppRunner(srv,access_log=None)
 await runner.setup()
 sock=socket.socket()
 # Keep IndexedDB model caches across normal launches. Preserve the private URL token.
 try:sock.bind(('127.0.0.1',0 if QA else 17936))
 except OSError:sock.bind(('127.0.0.1',0))
 address='127.0.0.1:'+str(sock.getsockname()[1])
 site=web.SockSite(runner,sock)
 await site.start()
 url='http://'+address+BASEURL
 if QA:
  (DATA/'qa.url.txt').write_text(url)
  print(url,flush=True)
 else:launch(url)
 last=time.monotonic()
 try:
  while True:
   await asyncio.sleep(1)
   if not QA and ctypes.windll.kernel32.WaitForSingleObject(lock,0)==0:
    if not active:launch(url)
    else:
     win=ctypes.windll.user32
     cb=ctypes.WINFUNCTYPE(ctypes.c_int,ctypes.c_void_p,ctypes.c_void_p)
     def show_window(hwnd,extra):
      text=ctypes.create_unicode_buffer(256)
      if win.IsWindowVisible(hwnd) and win.GetWindowTextW(hwnd,text,256) and '五月天舞台控制台 3' in text.value:
       if win.IsIconic(hwnd):win.ShowWindow(hwnd,9)
       win.SetForegroundWindow(hwnd)
       return 0
      return 1
     win.EnumWindows(cb(show_window),0)
    last=time.monotonic()
   if active or busy():last=time.monotonic()
   elif time.monotonic()-last>(3600 if QA else 75):break
 finally:await runner.cleanup()
if __name__=='__main__':
 try:
  if not QA:
   import ctypes
   lock=ctypes.windll.kernel32.CreateEventW(None,False,False,r'Local\MayStage_Console_2026_v3')
   if ctypes.windll.kernel32.GetLastError()==183:
    ctypes.windll.kernel32.SetEvent(lock)
    sys.exit()
  asyncio.run(main())
 except Exception:
  logging.exception('启动失败')
  if QA:raise
  import ctypes
  ctypes.windll.user32.MessageBoxW(0,'请检查显卡和文件是否完整，详细信息见程序目录内运行日志。','启动失败',16)



