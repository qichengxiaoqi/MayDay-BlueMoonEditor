// No Node bridge. All media, project data and rendering stay in the local editor.
const {app, BrowserWindow, Menu, session, dialog} = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const smoke = process.argv.includes('--smoke-test')
const profile = smoke ? fs.mkdtempSync(path.join(app.getPath('temp'), 'bluemoon-test-'))
                      : path.join(app.getPath('appData'), 'BlueMoonEditor')
app.setPath('userData', profile)
if (process.platform === 'win32') app.setAppUserModelId('io.github.qichengxiaoqi.bluemoon')
let win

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
    ses.setPermissionRequestHandler((_wc,_name,done)=>done(false))
    ses.setPermissionCheckHandler(()=>false)
    ses.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},
      (_req,done)=>done({cancel:true}))
    ses.on('will-download',(event,item)=>{
      if (!item.getURL().startsWith('blob:') || !/\.(mp4|webm|json|txt)$/i.test(item.getFilename())) {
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
