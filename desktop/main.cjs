// No Node bridge. All media, project data and rendering stay in the local editor.
const {app, BrowserWindow, Menu, session, dialog, protocol} = require('electron')
const {createHash} = require('node:crypto')
const files=require('./stemfiles.cjs')
protocol.registerSchemesAsPrivileged([{scheme:'bmfiles',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}])
const path = require('node:path')
const fs = require('node:fs')
const smoke = process.argv.includes('--smoke-test')
const profile = smoke ? fs.mkdtempSync(path.join(app.getPath('temp'), 'bluemoon-test-'))
                      : path.join(app.getPath('appData'), 'BlueMoonEditor')
app.setPath('userData', profile)
if (process.platform === 'win32') app.setAppUserModelId('io.github.qichengxiaoqi.bluemoon')
let win

function setupModels(ses) {
  const downloads=session.fromPartition('model-downloads')
  const headers={'Access-Control-Allow-Origin':'*','Cache-Control':'no-store','Content-Type':'application/octet-stream'}
  ses.protocol.handle('bmfiles',async req=>{
    const u=new URL(req.url)
    const file=files.find(f=>u.pathname==='/'+f.name)
    if(!file||req.method!=='GET'||u.search)return new Response(null,{status:403,headers})
    if(u.host==='local'){
      // No directory listing or arbitrary paths. Accept only exact public bytes.
      const src=path.join(app.getPath('downloads'),file.name)
      try{
        const stat=await fs.promises.lstat(src)
        if(stat.isFile()&&stat.size===file.bytes){
          const bytes=await fs.promises.readFile(src)
          if(createHash('sha256').update(bytes).digest('hex')===file.hash)return new Response(bytes,{headers})
        }
      }catch{}
      return new Response(null,{status:204,headers})
    }
    if(u.host!=='mirror')return new Response(null,{status:404,headers})
    try{
      const result=await downloads.fetch(file.cn,{credentials:'omit',cache:'no-store',signal:req.signal})
      if(result.ok)return new Response(result.body,{headers})
    }catch{}
    return new Response(null,{status:502,headers})
  })
}

async function openEditor() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 660,
    backgroundColor: '#090e18', autoHideMenuBar: true, show: false,
    title: 'BlueMoon Editor', icon: path.join(__dirname, 'icon.png'),
    webPreferences: {contextIsolation:true, sandbox:true, nodeIntegration:false,
                     webSecurity:true, webviewTag:false}
  })
  const wc = win.webContents
  wc.setWindowOpenHandler(() => ({action:'deny'}))
  wc.on('will-navigate', event => event.preventDefault())
  wc.on('page-title-updated', (event, title) => {
    event.preventDefault()
    win.setTitle('BlueMoon Editor  ·  ' + title)
  })
  win.once('ready-to-show', () => { if (!smoke) win.show() })
  win.on('closed', () => { win=null })
  await win.loadFile(path.join(__dirname, 'index.html'))
  if (smoke) {
    for (let attempt=0; attempt<80; attempt++) {
      const loaded=await wc.executeJavaScript(`
        !!(document.querySelector('#layer_paper') && document.querySelector('#status').hidden
           && document.querySelector('#live').width && window.indexedDB && window.MediaRecorder)`)
      if (loaded) return app.exit(0)
      await new Promise(r=>setTimeout(r,250))
    }
    app.exit(1)
  }
}

if (!smoke && !app.requestSingleInstanceLock()) app.quit()
else {
  if (smoke) setTimeout(()=>app.exit(1),35000).unref()
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore()
    if (win) { win.show(); win.focus() } else if (app.isReady()) openEditor()
  })
  app.on('window-all-closed', () => { if (process.platform!=='darwin') app.quit() })
  app.whenReady().then(async()=>{
    Menu.setApplicationMenu(process.platform==='darwin'?Menu.buildFromTemplate([
      {role:'appMenu'},{role:'editMenu'},{role:'windowMenu'}
    ]):null)
    const ses=session.defaultSession
    setupModels(ses)
    ses.setPermissionRequestHandler((_wc,_name,done)=>done(false))
    ses.setPermissionCheckHandler(()=>false)
    // Only allow model/runtime file reads and their CDN redirects. No media uploads.
    const resources=new Set(files.map(f=>f.name))
    const pending=new Set()
    const doneRequest=details=>pending.delete(details.id)
    ses.webRequest.onCompleted(doneRequest)
    ses.webRequest.onErrorOccurred(doneRequest)
    ses.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},
      (req,done)=>{
        const u=new URL(req.url)
        const valid=u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))
        const file=resources.has(u.pathname.split('/').pop())&&!u.search
        const allow=valid&&req.method==='GET'&&req.resourceType==='xhr'&&
          (file||pending.has(req.id))
        if(allow)pending.add(req.id)
        done({cancel:!allow})
      })
    ses.on('will-download',(event,item)=>{
      if (!item.getURL().startsWith('blob:') || !/\.(mp4|webm|json|txt|wav)$/i.test(item.getFilename())) {
        event.preventDefault()
        return
      }
      item.setSaveDialogOptions({title:'保存文件',defaultPath:path.join(app.getPath('downloads'),path.basename(item.getFilename()))})
      item.once('done',(_evt,state)=>{
        if(state==='interrupted') dialog.showErrorBox('保存未完成','请检查磁盘空间与写入权限，再尝试导出。')
      })
    })
    await openEditor()
    app.on('activate',()=>{if(!win)openEditor()})
  }).catch(err=>{console.error(err);app.exit(1)})
}
