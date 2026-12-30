import { packager } from '@electron/packager'
import { Resvg } from '@resvg/resvg-js'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const root=fileURLToPath(new URL('.',import.meta.url))
const meta=JSON.parse(readFileSync(join(root,'package.json')))
const version=(process.env.RELEASE_TAG||'v3.5.0').replace(/^v/,'')
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Use vMAJOR.MINOR.PATCH')
const dir=mkdtempSync(join(tmpdir(),'bluemoon-'))
const out=join(root,'dist')
const iconRoot=join(root,'icons')
mkdirSync(iconRoot,{recursive:true})
const svg=readFileSync(join(root,'../舞台引擎/five.svg'))
const png=size=>new Resvg(svg,{fitTo:{mode:'width',value:size}}).render().asPng()
writeFileSync(join(dir,'icon.png'),png(512))
const base=join(iconRoot,'five')
const ico=Buffer.alloc(22)
ico.writeUInt16LE(1,2);ico.writeUInt16LE(1,4);ico.writeUInt16LE(1,10);ico.writeUInt16LE(32,12)
const pic=png(256)
ico.writeUInt32LE(pic.length,14);ico.writeUInt32LE(22,18)
writeFileSync(base+'.ico',Buffer.concat([ico,pic]))
if(process.platform==='darwin'){
  const set=base+'.iconset'
  mkdirSync(set,{recursive:true})
  for(const s of [16,32,128,256,512]) for(const m of [1,2])
    writeFileSync(join(set,'icon_'+s+'x'+s+(m===2?'@2x':'')+'.png'),png(s*m))
  execFileSync('iconutil',['-c','icns',set])
}
// A clean staging directory prevents personal projects and build tools entering the app.
copyFileSync(join(root,'main.cjs'),join(dir,'main.cjs'))
copyFileSync(join(root,'../舞台引擎/stemfiles.js'),join(dir,'stemfiles.cjs'))
copyFileSync(join(root,'../web/index.html'),join(dir,'index.html'))
writeFileSync(join(dir,'package.json'),JSON.stringify({
  name:'bluemoon-editor',productName:'BlueMoonEditor',version,main:'main.cjs'
}))
const targets=(process.env.BUILD_ARCH||process.arch).split(',')
for(const arch of targets){
  if(!['arm64','x64'].includes(arch))throw Error('Unsupported CPU')
  const [dest]=await packager({
    name:'BlueMoonEditor',dir,out,platform:process.platform,arch,
    electronVersion:meta.electronVersion,appVersion:version,appBundleId:'io.github.qichengxiaoqi.bluemoon',
    icon:process.platform==='linux'?undefined:base,prune:false,overwrite:true,asar:true,
    win32metadata:{CompanyName:'BlueMoonEditor',FileDescription:'BlueMoon Editor',ProductName:'BlueMoonEditor'}
  })
  if(process.platform==='darwin'){
    const bundle=join(dest,'BlueMoonEditor.app')
    execFileSync('codesign',['--force','--deep','--sign','-',bundle],{stdio:'inherit'})
    execFileSync('codesign',['--verify','--deep','--strict',bundle],{stdio:'inherit'})
  }
  console.log(dest)
}
