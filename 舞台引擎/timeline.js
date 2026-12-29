'use strict';
// Editor UI. Desktop preview and the portable page use the same gesture handlers.
const toolIcons={
 pointer:'M5 3l14 9-7 1-3 7z',
 scissors:'M10 9L20 3M10 15l10 6M10 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M10 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M8 9l4 3-4 3',
 split:'M12 2v20M8 6H3v12h5M16 6h5v12h-5',
 paste:'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 12h8m-8 4h6',
 snap:'M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4zM4 9h5m6 0h5',
 flag:'M5 21V3h14l-4 5 4 5H5',more:'M4 12h1M12 12h1M20 12h1'
};
Object.assign(paths,toolIcons);
const editBar=$('editTools');
function tool(id,icon,title,fn,label=''){
 const b=document.createElement('button');
 b.id=id;b.title=title;b.setAttribute('aria-label',title.split(' ·')[0]);
 b.innerHTML=ic(icon)+label;b.onclick=fn;editBar.append(b)
}
function setBlade(on){blade=on;guide=null;board.style.cursor=on?'crosshair':'default';draw()}
tool('pointerTool','pointer','选择工具 · A',()=>setBlade(false));
tool('bladeTool','scissors','剪刀工具 · B 点片段直接切开',()=>setBlade(true));
tool('splitTool','split','播放头分割 · Ctrl+B',()=>splitAt(cursor(),batchIds.size?chosenItems():allItems()),'分割');
tool('copyTool','copy','复制 · Ctrl+C',()=>copyItems());
tool('pasteTool','paste','粘贴至播放头 · Ctrl+V',()=>pasteItems());
tool('removeTool','trash','删除所选 · Delete',removeBatch);
tool('markTool','flag','添加或编辑标记 · M',()=>markAt());
tool('autoSnap','snap','智能吸附 · N 拖动时按 Ctrl 暂停',()=>{autoSnap=!autoSnap;updateTools();toast(autoSnap?'智能吸附已开启':'智能吸附已关闭')},'吸附');
tool('moreTools','more','更多剪辑操作',()=>{let r=$('moreTools').getBoundingClientRect();openMenu(r.left,r.bottom,cursor())});
const untrim=node($('inspector'),'line','<button class="sub">恢复完整片段</button><span class="hint">已裁切 · 保留原始灯效时序</span>');
untrim.id='untrim';untrim.firstChild.onclick=restoreSource;
$('fitSelection').onclick=fitItems;
$('marks').onclick=()=>{
 pause();dialog('时间标记','<div id="markList"></div>');
 for(const m of [...project.markers].sort((a,b)=>a.at-b.at)){
  const line=node($('markList'),'line','<button></button><button class="sub push">编辑</button>');
  line.firstChild.textContent=time(m.at)+'　'+m.label;
  line.firstChild.onclick=()=>{dlg.close();seek(m.at,true)};
  line.lastChild.onclick=()=>markAt(m.at,true)
 }
};
$('zoomLevel').oninput=()=>zoomTo(D*Math.pow(Math.min(.75,D)/D,+$('zoomLevel').value/1000));
$('zoomLevel').onchange=()=>$('zoomLevel').blur();
$('shortcuts').onclick=()=>dialog('时间轴快捷键','<div class="keys">'+[
 ['选择 / 剪刀工具','A / B'],['分割所选 / 全轨','Ctrl+B / Ctrl+Shift+B'],['删除左侧 / 右侧','Q / W'],
 ['复制 / 剪切 / 粘贴','Ctrl+C / X / V'],['向后复制 / 删除','Ctrl+D / Delete'],['选择全部 / 取消','Ctrl+A / Esc'],
 ['打灯 / 标记 / 吸附','F / M / N'],['播放 / 预览标记','空格 / V'],['上一帧 / 下一帧','← / →'],
 ['移动所选一帧','Shift+← / →'],['上一处 / 下一处剪辑点','↑ / ↓'],['开头 / 末尾','Home / End'],
 ['设置入点 / 出点 / 循环','I / O / L'],['放大选区 / 全曲','Shift+Z / Z'],
 ['横移 / 鼠标位置缩放','滚轮 / Ctrl+滚轮'],['撤销 / 重做','Ctrl+Z / Ctrl+Shift+Z'],
 ['保存副本','Ctrl+S'],['上一个 / 下一个灯点',', / .']
 ].map(([a,b])=>'<div>'+a+'<kbd>'+b+'</kbd></div>').join('')+'</div><p>拖动片段两端裁切，右键可恢复。Alt 强制框选，Shift 加选，拖动中按 Ctrl 跳过吸附，Esc 取消本次拖动。双击标记修改名称。Mac 可用 ⌘ 代替 Ctrl。</p>');
function updateTools(){
 const any=batchIds.size>0;
 for(const id of ['copyTool','removeTool','fitSelection'])$(id).disabled=!any;
 $('pasteTool').disabled=!clipboard.length;
 const count=project?.markers?.length||0;
 if($('marks').dataset.count!==String(count)){
  $('marks').dataset.count=count;$('marks').textContent='标记 '+count;$('marks').disabled=!count
 }
 for(const [id,on] of [['autoSnap',autoSnap],['bladeTool',blade],['pointerTool',!blade]]){
  $(id).classList.toggle('on',on);$(id).setAttribute('aria-pressed',on)
 }
 const z=$('zoomLevel');z.value=D<=.75?0:1000*Math.log(zoom/D)/Math.log(.75/D);range(z);
 let hint=blade?'剪刀 · 单击切开，按 A 回到选择':any?'拖两端裁切 · Ctrl+B 分割 · 右键更多操作':'拖框多选 · 双击添加 · Ctrl + 滚轮缩放 · B 剪刀';
 if(batchDrag?.info)hint=batchDrag.info;
 if($('editHint').textContent!==hint)$('editHint').textContent=hint
}
function drawLock(i,y){
 cx.save();cx.translate(82,y);cx.strokeStyle=locks.has(i)?'#ffc28a':'#70839f';cx.lineWidth=1.25;
 cx.beginPath();cx.roundRect(-4.5,-1,9,6.5,1.4);cx.stroke();
 cx.beginPath();cx.moveTo(-3,-1);cx.lineTo(-3,-3);cx.arc(0,-3,3,Math.PI,locks.has(i)?2*Math.PI:1.83*Math.PI);if(locks.has(i))cx.lineTo(3,-1);cx.stroke();cx.restore()
}
function toggleLock(i){
 if(locks.has(i))locks.delete(i);else locks.add(i);
 selectIds([...batchIds]);toast(names[i]+(locks.has(i)?'已锁定 · 跨组灯点同步保护':'已解锁'))
}
function drawClips({row,rh,x,box,txt,left,ww,path}){
 const items=allItems().sort((a,b)=>Number(batchIds.has(a.id))-Number(batchIds.has(b.id)));
 for(const e of items){
  const [from,to]=span(e);if(from>start+zoom||to<start)continue;
  const l=x(from),r=Math.max(l+5,x(to)),w=r-l,hot=batchIds.has(e.id),o=originTime(e),muted=e.mute;
  for(const k of rowsOf(e)){
   const y=row(k)+1.5,h=rh-3,col=muted?'#8791aa':e.kind==='stick'?e.a:e.type==='dark'?'#ff9d73':tones[k];
   const u=x(e.at);
   view.items.push({l,r,k,u,e,hot});
   cx.save();cx.beginPath();cx.roundRect(l,y,w,h,Math.min(w*.35,h*.33,4));cx.clip();
   box(l,y,w,h,'#0b1727');box(l,y,w,h,col+(hot?'86':muted?'30':'51'));
   box(l,y,w,2,col);
   if(!e.kind){
    for(let i=0;i<(['repeat','chase'].includes(e.type)?e.count:1);i++){
     const peak=o+i*e.interval/1000;
     if(e.type==='chase'){
      let a=e.bank&5,b=e.bank&10;if(!a||!b){a=e.bank&3;b=e.bank&12}
      if(a&&b&&!((i%2?b:a)&lanes[k]))continue
     }
     const mid=y+h*(1-e.power*.84/100);
     path([[x(peak-e.rise/1000),y+h],[x(peak),mid],[x(peak+e.hold/1000),mid],[x(peak+(e.hold+e.fade)/1000),y+h]],col+'ad');
     box(x(peak)-.75,y,1.5,h,col);
    }
   }else if(e.kind==='stick'){
    const gradient=cx.createLinearGradient(l,y,r,y);gradient.addColorStop(0,e.a);gradient.addColorStop(1,e.b);
    box(l,y,w,h,gradient);box(l,y,w,h,muted?'#030714b0':'#07163260')
   }else box(l,y+h-3,w*e.power/100,2,col+'a0');
   if(e.kind==='paper'){
    const stop=x(o+e.dur);
    if(stop<r)box(Math.max(l,stop),y,r-Math.max(l,stop),h,'#09132380');
    if(stop>l&&stop<r)box(stop,y,1.5,h,'#ffbdda')
   }
   if(w>42&&h>=12){
    const lengthText=e.kind==='paper'&&!e.crop?'喷 '+round(e.dur):round(to-from);
    const str=(muted?'停用 ':'')+labelOf(e)+(w>105?'  '+lengthText+' s':'');
    const xx=Math.max(l,left)+8;cx.shadowColor='#061427';cx.shadowBlur=3;
    txt(str,xx,y+h/2+1,'#f1f7ff','11px Microsoft YaHei');cx.shadowBlur=0
   }
   if(hot){
    cx.lineWidth=2.5;cx.strokeStyle='#f1fbff';cx.stroke();
    if(w>15){box(l,y,4,h,'#f1fbff');box(r-4,y,4,h,'#f1fbff')}
   }
   cx.restore()
  }
 }
 for(const k of locks)box(left,row(k),ww,rh,'#07091088');
 for(const m of project.markers||[]){
  const p=x(m.at),y=view.ov;
  box(p-.5,y,1,view.h-y,'#fbe17665');path([[p-5,y],[p+5,y],[p+5,y+9],[p,y+14],[p-5,y+9]],'#ffda62');
  if(zoom<40&&m.label){
   const label=m.label.slice(0,12);
   cx.font='11px Microsoft YaHei';box(p+6,y+1,cx.measureText(label).width+8,17,'#3d3320');
   txt(label,p+10,y+10,'#ffe698','11px Microsoft YaHei')
  }
 }
 const q=batchDrag;
 if(q?.mode==='box'&&q.moved){
  const x0=x(q.at),w=q.last.px-x0,h=q.last.y-q.y;
  box(x0,q.y,w,h,'#47b3ff3f');cx.strokeStyle='#9adeff';cx.strokeRect(x0,q.y,w,h)
 }
}
function drawGuide({box,txt,x}){
 const p=guide??hoverAt;
 if(p==null||playing)return;
 const u=x(p),y=view.ov;
 box(u-.6,y,1.2,view.h-y,guide!==null?'#56f5da':blade?'#ff8a76':'#c6ddff72');
 const label=time(p),xx=clamp(u+6,view.left,view.left+view.ww-87);
 box(xx,y+1,86,20,'#061220ef');txt(label,xx+6,y+11,guide!==null?'#66f8df':'#d2e5ff','12px Consolas')
}
function coord(ev){
 const v=view,r=board.getBoundingClientRect(),px=ev.clientX-r.left,y=ev.clientY-r.top;
 const ratio=clamp((px-v.left)/v.ww,0,1);
 const at=clamp(start+zoom*ratio,0,D),k=Math.floor((y-v.row0)/v.rh);
 let bound=-1;
 if(y>=v.ruler&&y<=v.ruler+16)bound=project.loop.findIndex(p=>Math.abs(px-v.x(p))<8);
 const marker=y>=v.ov&&y<v.ruler?(project.markers||[]).find(m=>Math.abs(v.x(m.at)-px)<6):null;
 const hit=v.items.filter(z=>z.k===k&&px>=z.l-2&&px<=z.r+2);
 const score=z=>(px>=z.l&&px<z.r?0:10000)+(z.hot?0:1000)+Math.min(999,Math.abs(px-z.u));
 const item=hit.sort((a,b)=>score(a)-score(b))[0];
 let edge='';
 if(item&&item.r-item.l>=16){
  const margin=Math.min(7,(item.r-item.l)*.25);
  if(Math.abs(px-item.l)<=margin)edge='left';
  if(Math.abs(px-item.r)<=margin)edge='right'
 }
 return {px,y,k,at,item,bound,marker,edge,overview:ratio*D}
}
let hoverAt=null,scrollFrame=0;
function locate(v){
 t=round(clamp(v,0,D));clock();frame();draw()
}
function beginGesture(ev){
 if(!view||drag||batchDrag||![0,1].includes(ev.button))return;
 const z=coord(ev),{k,px,y,at,item,edge}=z,track=k>=0&&k<names.length;
 if(px<view.left){
  if(track&&px>66)toggleLock(k);
  else if(track)selectIds(allItems().filter(e=>rowsOf(e).includes(k)).map(e=>e.id));
  return
 }
 ev.preventDefault();document.activeElement?.blur();board.focus({preventScroll:true});hoverAt=null;
 if(ev.button===1){board.setPointerCapture(ev.pointerId);drag={mode:'pan',x:px,start};return}
 pause();const old=snapshot();
 if(z.marker){
  board.setPointerCapture(ev.pointerId);
  const points=editPoints().filter(v=>v!==z.marker.at);
  drag={mode:'marker',marker:z.marker,x:px,y,at,old,points,origin:z.marker.at};return
 }
 if(!track){
  board.setPointerCapture(ev.pointerId);
  if(y<view.ov){drag={mode:'overview',old};seek(z.overview,true)}
  else if(z.bound!==-1)drag={mode:'bound',x:px,y,start,i:z.bound,old,points:editPoints()};
  else{drag={mode:'seek',old,x:px,y,points:editPoints(new Set(),false)};locate(at)}
  return
 }
 const extend=ev.shiftKey||ev.ctrlKey||ev.metaKey,base=extend?[...batchIds]:[];
 if(item&&!ev.altKey){
  const e=item.e;
  if(locked(e))return toast('该片段涉及已锁定轨道');
  if(blade){splitAt(at,[e]);return}
  if(extend&&batchIds.has(e.id))return selectIds(base.filter(id=>id!==e.id));
  if(!batchIds.has(e.id))selectIds([...base,e.id]);
  const trim=edge&&!extend&&batchIds.size===1;
  const items=chosenItems(),anchors=[e.at,...items.flatMap(v=>[...span(v),v.at])];
  batchDrag={mode:trim?'trim':'move',old,at,y,x:px,e,edge,original:dup(e),row:k,extend,anchors,
   points:editPoints(batchIds),orig:items.map(v=>[v,v.at])}
 }else batchDrag={mode:'box',x:px,y,at,base,old};
 board.setPointerCapture(ev.pointerId)
}

function trimDrag(q,d,skip){
 const {e,original:o}=q,left=q.edge==='left';
 const [a,b]=span(o),origin=originTime(o),[mn,mx]=sourceSpan(o);
 const target=left?a:b;
 const v=round(target+snapDelta([target],d,q.points,skip));
 const limit=o.kind==='stick'?0:minClip;
 delete e.crop;Object.assign(e,o);
 if(o.kind==='stick'){
  if(left)e.at=round(clamp(v,0,b));
  e.dur=round(left?b-e.at:clamp(v-a,0,D-a))
 }else if(o.kind==='paper'&&!o.crop&&!left&&v-a>=3.1){
  e.dur=round(clamp(v-a-3,.1,3600))
 }else if(o.kind&&o.kind!=='paper'&&!o.crop&&!left){
  e.dur=round(clamp(v-a,minClip,D-a))
 }else if(!o.kind&&!o.crop&&v>b&&!left){
  e.hold=clamp(o.hold+Math.round((Math.min(D,v)-b)*1000),0,30000)
 }else if(!o.kind&&!o.crop&&v<a&&left){
  e.rise=clamp(o.rise+Math.round((a-Math.max(0,v))*1000),0,3000)
 }else if(left){
  cropTo(e,clamp(v,Math.max(0,origin+mn),b-limit),b)
 }else{
  cropTo(e,Math.max(0,a),clamp(v,Math.max(0,a)+limit,Math.min(D,origin+mx)))
 }
 const [l,r]=span(e);q.info=(left?'入点 ':'出点 ')+time(left?l:r)+'　时长 '+time(r-l);
 if(Math.abs((left?l:r)-guide)>.001)guide=null
}
function moveGesture(ev,scrolling=false){
 if(!view)return;
 const z=coord(ev),q=batchDrag||drag,skip=ev.ctrlKey||ev.metaKey;
 if(!q){
  const over=z.px>=view.left;
  const tip=!over?(z.px>66?'锁定 / 解锁此轨':'选择此轨所有事件'):z.marker?z.marker.label+' · 双击编辑':z.item?labelOf(z.item.e)+' · '+time(showStart(z.item.e))+' – '+time(showEnd(z.item.e)):z.bound>=0?'调整循环边界':z.y<view.ov?'全曲定位':'';
  board.title=tip;
  board.style.cursor=!over||z.marker?'pointer':z.bound>=0?'ew-resize':blade?'crosshair':z.item?(locked(z.item.e)?'not-allowed':z.edge?'ew-resize':'grab'):'crosshair';
  hoverAt=over&&z.y>=view.ov&&!z.marker?z.at:null;
  if(!playing)draw();return
 }
 if(q.mode==='overview')return seek(z.overview,true);
 if(q.mode==='pan'){start=clamp(q.start+(q.x-z.px)*zoom/view.ww,0,D-zoom);draw();return}
 if(!q.moved&&Math.hypot(z.px-q.x,z.y-q.y)<3)return;
 q.moved=true;q.last=z;
 if(!scrolling){
  cancelAnimationFrame(scrollFrame);
  const speed=clamp((z.px-view.left-view.ww+22)/25,0,1)-clamp((view.left+22-z.px)/25,0,1);
  if(speed&&zoom<D){
   function edgeScroll(){
    if(q!==(batchDrag||drag))return;
    const next=clamp(start+speed*zoom*.012,0,D-zoom);
    if(next!==start){start=next;moveGesture(ev,true);scrollFrame=requestAnimationFrame(edgeScroll)}
   }
   scrollFrame=requestAnimationFrame(edgeScroll)
  }
 }
 if(q.mode==='seek'){locate(z.at+snapDelta([z.at],0,q.points,skip));return}
 if(q.mode==='marker'){
  const d=snapDelta([q.origin],z.at-q.at,q.points,skip);
  q.marker.at=round(clamp(q.origin+d,0,D));guide=q.marker.at;draw();return
 }
 if(q.mode==='bound'){
  const i=q.i,a=project.loop,at=q.old.p.loop[i];
  a[i]=round(clamp(at+snapDelta([at],(z.px-q.x)*zoom/view.ww+start-q.start,q.points,skip),i?a[0]+.1:0,i?D:a[1]-.1));
  $(i?'b':'a').value=time(a[i]);draw();return
 }
 if(q.mode==='box'){
  const l=Math.min(z.at,q.at),r=Math.max(z.at,q.at),hi=Math.min(z.y,q.y),lo=Math.max(z.y,q.y);
  batchIds=new Set(q.base);sel=0;
  for(const e of allItems())if(!locked(e)&&l<=span(e)[1]&&r>=span(e)[0]&&rowsOf(e).some(k=>{
   const y=view.row0+k*view.rh;
   return hi<=y+view.rh-1&&lo>=y+1
  }))batchIds.add(e.id);
  statusCount();draw();return
 }
 if(q.mode==='trim'){
  if(span(q.original)[1]-span(q.original)[0]<minClip&&q.original.kind!=='stick')return;
  trimDrag(q,z.at-q.at,skip)
 }
 else{
  const d=snapDelta(q.anchors,z.at-q.at,q.points,skip);
  const delta=deltaFor(q.orig,d);if(delta!==d)guide=null;
  for(const [e,orig] of q.orig)e.at=round(orig+delta);
  q.info='移动 '+(delta>=0?'+':'−')+time(Math.abs(delta))+'　起点 '+time(showStart(q.e));
  if(q.orig.length===1&&!q.e.kind&&q.original.bank===lanes[q.row]){
   const changeTrack=Math.abs(z.y-q.y)>view.rh*.62&&z.k>=0&&z.k<4&&!locks.has(z.k);
   q.e.bank=changeTrack?lanes[z.k]:q.original.bank;
   if(changeTrack)q.info+='　→ '+names[z.k]
  }
 }
 if(sel)$('at').value=time(q.e.at);
 if($('batchAt'))$('batchAt').value=time(Math.min(...q.orig.map(a=>a[0].at)));
 rev++;frame();draw()
}
function finishGesture(cancel=false){
 const q=batchDrag||drag;if(!q)return;
 cancelAnimationFrame(scrollFrame);guide=null;batchDrag=null;drag=null;
 if(cancel&&q.old){
  project=q.old.p;rev++;selectIds(q.old.ids);seek(project.pos);if(dirty)autosave();return
 }
 if(q.mode==='box'){
  selectIds(q.moved?[...batchIds]:q.base);if(!q.moved)seek(q.at)
 }else if(q.e){
  if(q.moved)remember(q.old);
  selectIds(!q.moved&&!q.extend?[q.e.id]:[...batchIds]);
  if(q.moved)changed()
 }else if(q.mode==='marker'&&!q.moved)seek(q.marker.at);
 else if(['bound','marker'].includes(q.mode)&&q.moved){remember(q.old);refresh();changed()}
 if(q.mode!=='pan')song.currentTime=t;
 draw()
}
board.onpointerdown=beginGesture;
board.onpointermove=e=>moveGesture(e);
board.onpointerup=()=>finishGesture();
board.onpointercancel=board.onlostpointercapture=()=>finishGesture(true);
board.onpointerleave=()=>{hoverAt=null;if(!drag&&!batchDrag)draw()};
board.ondblclick=ev=>{
 const z=coord(ev);if(z.px<=view.left)return;
 if(z.marker)return markAt(z.marker.at,true);
 if(z.item||blade)return;
 if(z.k>=4&&z.k<names.length)insertPart(partTypes[z.k-4],z.at);
 else if(z.k>=0&&z.k<4)add(z.at,lanes[z.k])
};
board.addEventListener('wheel',ev=>{
 ev.preventDefault();if(!view||drag||batchDrag)return;
 const z=coord(ev);
 if(ev.ctrlKey||ev.metaKey||ev.shiftKey)zoomTo(zoom*((ev.deltaY||ev.deltaX)>0?1.22:1/1.22),z.at);
 else start=clamp(start+zoom*clamp((ev.deltaX||ev.deltaY)*(ev.deltaMode?18:1)/1100,-.35,.35),0,D-zoom);
 hoverAt=null;draw()
},{passive:false});
const menu=$('clipMenu');
function closeMenu(){menu.hidden=true}
function openMenu(x,y,at){
 menu.replaceChildren();menu.hidden=false;const any=batchIds.size>0;
 function entry(name,key,fn,allow=true){
  const b=node(menu,'','<button role="menuitem">'+name+'<small>'+key+'</small></button>').firstChild;
  b.disabled=!allow;b.onclick=()=>{closeMenu();fn()}
 }
 entry('在此分割','Ctrl+B',()=>splitAt(at,any?chosenItems():allItems()));
 entry('全轨分割','Ctrl+Shift+B',()=>splitAt(at,allItems()));
 entry('删除播放头左侧','Q',()=>cutSide(true),any);
 entry('删除播放头右侧','W',()=>cutSide(false),any);
 entry('恢复完整片段','',restoreSource,chosenItems().some(e=>e.crop));
 menu.append(document.createElement('hr'));
 entry('剪切','Ctrl+X',()=>copyItems(true),any);entry('复制','Ctrl+C',()=>copyItems(),any);
 entry('粘贴到此处','Ctrl+V',()=>pasteItems(at),!!clipboard.length);
 entry('向后复制','Ctrl+D',()=>cloneBatch(),any);
 entry('切换停用','',setMute,any);entry('删除所选','Del',removeBatch,any);
 menu.append(document.createElement('hr'));
 entry('在此添加标记','M',()=>markAt(at));entry('查看快捷键','?',()=>$('shortcuts').click());
 menu.style.left=clamp(x,5,innerWidth-menu.offsetWidth-6)+'px';menu.style.top=clamp(y,5,innerHeight-menu.offsetHeight-6)+'px';
 menu.querySelector('button').focus({preventScroll:true})
}
board.oncontextmenu=ev=>{
 ev.preventDefault();if(!view||batchDrag||drag)return;
 const z=coord(ev);pause();
 if(z.marker)return markAt(z.marker.at,true);
 if(z.px<view.left&&z.k>=0&&z.k<names.length)return toggleLock(z.k);
 if(z.item&&!batchIds.has(z.item.e.id))selectIds([z.item.e.id]);
 openMenu(ev.clientX,ev.clientY,z.y<view.ov?z.overview:z.at)
};
document.addEventListener('pointerdown',ev=>{if(!menu.contains(ev.target))closeMenu()},true);
window.addEventListener('blur',()=>{closeMenu();finishGesture(true)});
const splitter=$('splitter');
function setHeight(h){
 const p=document.querySelector('main');
 if(h)p.style.setProperty('--tl',clamp(h,245,Math.max(245,p.clientHeight-260))+'px');
 else p.style.removeProperty('--tl')
}
splitter.onpointerdown=e=>{
 e.preventDefault();splitter.setPointerCapture(e.pointerId);
 const h=$('timeline').offsetHeight;
 splitter.onpointermove=v=>setHeight(h+e.clientY-v.clientY)
};
splitter.onpointerup=splitter.onpointercancel=()=>splitter.onpointermove=null;
splitter.ondblclick=()=>setHeight();
splitter.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();e.stopPropagation();setHeight($('timeline').offsetHeight+(e.key==='ArrowUp'?20:-20))}};
window.addEventListener('resize',()=>{closeMenu();if(document.querySelector('main').style.getPropertyValue('--tl'))setHeight($('timeline').offsetHeight)});
document.addEventListener('keydown',ev=>{
 if(!project||dlg.open||ev.isComposing)return;
 const k=ev.key.toLowerCase(),cmd=ev.ctrlKey||ev.metaKey;
 if(!menu.hidden){
  if(k==='escape'){ev.preventDefault();closeMenu();return}
  if(['enter','tab',' '].includes(k))return;closeMenu()
 }
 if(handleDrag||batchDrag||drag){
  if(k==='escape'){
   if(handleDrag){project=handleDrag.old.p;handleDrag=null;refresh();changed()}
   else finishGesture(true)
  }
  ev.preventDefault();return
 }
 if(ev.target.matches('input:not([type=range]):not([type=checkbox]),select,textarea,[contenteditable=true]')){
  if(k==='enter')ev.target.blur();return
 }
 if(ev.altKey)return;
 if(k==='escape'&&blade){ev.preventDefault();return setBlade(false)}
 const shortcuts=cmd?{
  b:()=>splitAt(cursor(),ev.shiftKey||!batchIds.size?allItems():chosenItems()),
  c:()=>copyItems(),x:()=>copyItems(true),v:()=>pasteItems(),
  z:()=>$(ev.shiftKey?'redo':'undo').click(),y:()=>$('redo').click(),s:()=>copyPlan().then(()=>toast('已保存副本'))
 }:{
  a:()=>setBlade(false),b:()=>setBlade(true),q:()=>cutSide(true),w:()=>cutSide(false),m:()=>markAt(),
  n:()=>$('autoSnap').click(),z:()=>ev.shiftKey?fitItems():zoomTo(D),
  home:()=>{pause();seek(0,true)},end:()=>{pause();seek(D,true)},arrowup:()=>jumpEdit(-1),arrowdown:()=>jumpEdit(1),
  '=':()=>$('plus').click(),'+':()=>$('plus').click(),'-':()=>$('minus').click(),
  '?':()=>$('shortcuts').click(),v:toggleLayout,' ':toggle,f:()=>add(),l:()=>looping(!loop),
  i:()=>bounds(0,cursor()),o:()=>bounds(1,cursor()),'[':()=>bounds(0,cursor()),']':()=>bounds(1,cursor()),',':()=>adjacent(-1),'.':()=>adjacent(1),
  escape:()=>$('newMode').click(),arrowleft:()=>step(-1),arrowright:()=>step(1)
 };
 if(ev.repeat&&!k.startsWith('arrow')){if(shortcuts[k]||['delete','backspace','d'].includes(k))ev.preventDefault();return}
 if(batchKeys(ev,k))return;
 if(Object.hasOwn(shortcuts,k)){ev.preventDefault();shortcuts[k]()}
});

function downloadBlob(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function addProjectExchange(replace){
 if(webMode)$('openPlans').hidden=true;
 node($('body'),'line','<button id="writeJson" class="sub">下载工程 JSON</button><button id="readJson" class="sub">导入工程 JSON</button><input type="file" accept=".json" id="fileJson" hidden>');
 node($('body'),'hint','工程文件含编排和标记，不含素材。跨设备打开时，缺失的音乐按原时长静音，背景和图标恢复默认。');
 $('writeJson').onclick=()=>{
  downloadBlob(new Blob([JSON.stringify({...project,pos:round(t)},null,2)],{type:'application/json'}),'舞台编排_'+Date.now()+'.json')
 };
 $('readJson').onclick=()=>$('fileJson').click();
 $('fileJson').onchange=async ev=>{
  const f=ev.target.files[0];if(!f)return;ev.target.value='';
  try{
   if(f.size>1400000)throw Error('工程文件过大');
   const p=JSON.parse((await f.text()).replace(/^\uFEFF/,''));
   if(p.version!==3||!p.stage||!p.rigs||!Array.isArray(p.events)||!Array.isArray(p.parts))throw Error('需要第三版完整工程');
   const missing=[];
   if(p.song!=='silent'&&getMedia(p.song)?.kind!=='audio'){p.song='silent';missing.push('音乐')}
   if(p.stage.back!=='stars'&&!['video','image'].includes(getMedia(p.stage.back)?.kind)){p.stage.back='stars';missing.push('背景')}
   if(p.stage.badge!=='builtin'&&getMedia(p.stage.badge)?.kind!=='badge'){p.stage.badge='builtin';missing.push('图标')}
   if(webMode&&p.stage.legacy){p.stage.legacy=0;missing.push('旧版段落曲线')}
   const clean=await api('validate',{show:p});
   if(missing.length&&!confirm('此处缺少'+missing.join('、')+'，将使用默认素材或静音。继续导入吗？'))return;
   await replace(clean)
  }catch(e){toast('导入失败 · '+e.message)}
 }
}
