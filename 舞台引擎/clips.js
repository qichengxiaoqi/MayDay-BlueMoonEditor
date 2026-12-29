'use strict';
// Timeline time is always in seconds. A crop stores the visible interval relative
// to the original peak (lights) or emitter start (particles), preserving phase.
function sourceSpan(e){
 if(e.kind)return [0,round(e.dur+(e.kind==='paper'?3:0))];
 const fan=e.type==='fan';
 return [round(-e.rise/1000-(fan?.42:0)),round(duration(e)+(fan?1.74:0))];
}
function originTime(e){return round(e.at-(e.crop?.[0]||0))}
function span(e){
 if(e.crop)return [e.at,round(e.at+e.crop[1]-e.crop[0])];
 const [a,b]=sourceSpan(e);
 return [round(e.at+a),round(e.at+b)]
}
function cropTo(e,l,r){
 const origin=originTime(e);
 e.crop=[round(l-origin),round(r-origin)];e.at=round(l)
}

// All timeline edits share a single history entry, including linked lamp banks.
const rowsOf=e=>e.kind?[4+partTypes.indexOf(e.kind)]:lanes.flatMap((mask,i)=>e.bank&mask?[i]:[]);
const locks=new Set(),locked=e=>rowsOf(e).some(k=>locks.has(k));
const labelOf=e=>e.kind?partLabels[e.kind]:({chase:'追闪',repeat:'连闪',flash:'单闪',fan:'全开',dark:'压暗'})[e.type];
const showStart=e=>Math.max(0,span(e)[0]),showEnd=e=>Math.min(D,span(e)[1]);
const minClip=.033;
let clipboard=[],blade=false,autoSnap=true,guide=null;
function resetEditSession(){
 locks.clear();blade=false;batchIds.clear();sel=0;guide=null;batchDrag=null;drag=null
}
function canAdd(items){
 for(const key of ['events','parts']){
  if(project[key].length+items.filter(e=>!!e.kind===(key==='parts')).length>1800){
   toast('该轨道类型已达到 1800 项上限');return false
  }
 }
 if(items.some(locked)){toast('请先解锁涉及的轨道');return false}
 return true
}
function splitAt(at,items=chosenItems()){
 at=round(at);
 const targets=items.filter(e=>e.kind!=='stick'&&!locked(e)&&at-showStart(e)>=minClip-.0001&&showEnd(e)-at>=minClip-.0001);
 if(!targets.length)return toast('请在片段内部切开，两侧各留一帧。变色点可调渐变时长');
 if(!canAdd(targets))return;
 pause();remember();let id=nextId(),ids=[];
 for(const e of targets){
  const [l,r]=span(e),copy={...e,id:id++};
  cropTo(e,Math.max(0,l),at);cropTo(copy,at,r);
  project[e.kind?'parts':'events'].push(copy);ids.push(copy.id)
 }
 selectIds(ids);seek(at);changed();toast('已分割 '+ids.length+' 项，选中右段')
}
function restoreSource(){
 const items=chosenItems().filter(e=>e.crop&&!locked(e));
 if(items.some(e=>originTime(e)<0||originTime(e)>D))return toast('原始起点超出时间轴，请先把片段移回工程内');
 if(items.length)commitBatch(()=>{for(const e of items){e.at=originTime(e);delete e.crop}})
}
function cutSide(left){
 const x=round(cursor());
 const a=chosenItems().filter(e=>e.kind!=='stick'&&x>=showStart(e)+minClip&&x<=showEnd(e)-minClip);
 if(!a.length)return toast('请选中横跨播放头的灯光或焰火片段');
 pause();commitBatch(()=>a.forEach(e=>cropTo(e,left?x:showStart(e),left?span(e)[1]:x)))
}
function copyItems(cut=false){
 const items=chosenItems();if(!items.length)return;
 clipboard=dup(items);if(cut)removeBatch();
 updateTools();toast((cut?'已剪切 ':'已复制 ')+items.length+' 项 · 在目标处粘贴')
}
function cloned(items,delta){
 let id=nextId();
 return items.map(e=>({...e,at:round(e.at+delta),id:id++}))
}
function pasteItems(at=cursor(),items=clipboard,duplicate=false){
 if(!items.length)return toast('请先复制时间轴片段');
 if(!canAdd(items))return;
 const first=Math.min(...items.map(showStart)),last=Math.max(...items.map(showEnd));
 const delta=round(duplicate?Math.max(last-first,60/project.stage.bpm):at-first);
 const copies=cloned(items,delta);
 if(copies.some(e=>e.at<0||e.at>=D)||last+delta>D+.001)return toast('剩余时长不足，请把播放头向前移');
 if(!delta&&!duplicate&&items.some(e=>allItems().some(v=>v.id===e.id&&v.at===e.at)))return toast('请先移动播放头，避免重复粘贴在原位');
 pause();remember();
 for(const e of copies)project[e.kind?'parts':'events'].push(e);
 selectIds(copies.map(e=>e.id));seek(first+delta);changed()
}
function setMute(){
 const items=chosenItems(),mute=!items.every(e=>e.mute);
 if(items.length)commitBatch(()=>items.forEach(e=>e.mute=mute))
}
function fitItems(){
 const a=chosenItems();
 if(!a.length)return zoomTo(D);
 const l=Math.min(...a.map(showStart)),r=Math.max(...a.map(showEnd));
 zoom=clamp((r-l)*1.25,Math.min(.75,D),D);start=clamp((l+r-zoom)/2,0,D-zoom);draw()
}
function markAt(at=cursor(),edit=false){
 const p=round(at),marks=project.markers||[];
 let m=marks.find(m=>Math.abs(m.at-p)<.015);
 if(!m&&!edit){
  if(marks.length>=1000)return toast('标记已满');
  remember();(project.markers??=[]).push({at:p,label:'标记 '+(marks.length+1)});changed();return
 }
 if(!m)return;
 pause();dialog('时间标记 · '+time(m.at),'<input id="markName" aria-label="标记名称" maxlength="32"><div class="line"><button class="sub warn" id="delMark">删除标记</button><button class="primary push" id="saveMark">保存</button></div>');
 const el=$('markName');el.value=m.label;el.select();
 $('saveMark').onclick=()=>{remember();m.label=el.value.trim()||'标记';dlg.close();changed()};
 el.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.stopPropagation();$('saveMark').click()}};
 $('delMark').onclick=()=>{remember();project.markers=marks.filter(v=>v!==m);dlg.close();changed()}
}
function editPoints(ignore=new Set(),playhead=true){
 const dots=[0,D,...project.loop,...(project.markers||[]).map(m=>m.at)];
 if(playhead)dots.push(cursor());
 for(const e of allItems())if(!ignore.has(e.id))dots.push(showStart(e),e.at,showEnd(e));
 return [...new Set(dots)].sort((a,b)=>a-b)
}
function jumpEdit(dir){
 const points=editPoints(new Set(),false);pause();
 const list=dir<0?points.reverse():points;
 seek(list.find(v=>(v-t)*dir>.001)??(dir<0?0:D),true)
}
function snapDelta(anchors,delta,targets,skip){
 guide=null;
 if(skip)return round(delta);
 let best=7*zoom/view.ww,adjust=0;
 if(autoSnap)for(const a of anchors){
  const v=a+delta;
  let lo=0,hi=targets.length;
  while(lo<hi){const m=(lo+hi)>>1;if(targets[m]<v)lo=m+1;else hi=m}
  for(const target of [targets[lo],targets[lo-1]])if(Math.abs(target-v)<best){
   best=Math.abs(target-v);adjust=target-v;guide=target
  }
 }
 if(guide===null&&snapping){guide=snapTime(anchors[0]+delta);adjust=guide-anchors[0]-delta}
 return round(delta+adjust)
}
