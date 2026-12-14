'use strict'
const $=id=>document.getElementById(id),ctx=$('view').getContext('2d'),vid=$('video'),input=$('input'),raw=input.getContext('2d')
const text=(id,t)=>$(id).textContent=t
const types=['汽車','機車','公車','貨車','行人']
let archive=[],historyPaths=[],lastFrameAt=0
let demo=0,examples,flow,active=[],stamp=0,job=0,timer,worker,stream,objectUrl,frames=0,running=false
function reset(){
 flow=new Flow({axis:$('axis').value,a:+$('a').value/100,b:+$('b').value/100,meters:demo<0?+$('meters').value:0})
 frames=0;active=[];stamp=0;historyPaths=[]
}
function renderBins(){
 const bins=flow.series()
 const el=$('timeline');el.replaceChildren()
 const peak=Math.max(1,...bins.flatMap(b=>[b.cars,b.people]))
 for(const b of bins){
  const col=document.createElement('div')
  const note=b.count===0?'缺影格':b.gap?'中斷':b.count/(b.end-b.start)<3?'稀疏':b.end-b.start<10?'未滿 10 秒':''
  const values=[b.cars,b.people]
  const period=document.createElement('small')
  period.textContent=b.start+'–'+Number(b.end.toFixed(1))+' 秒'
  col.append(period)
  values.forEach((v,i)=>{
   const bar=document.createElement('div')
   bar.className=i?'person':'vehicle'
   const known=b.count&&!(demo===0&&i)
   bar.style.setProperty('--width',known?100*v/peak+'%':'0%')
   bar.textContent=known?v+(i?' 人':' 車'):'–'
   col.append(bar)
  })
  const sp=document.createElement('small');sp.textContent=b.speed===null?'–':Math.round(b.speed)+' km/h';col.append(sp)
  const flag=document.createElement('small');flag.className='speed';flag.textContent=note;col.append(flag)
  el.append(col)
 }
}
function render(){
 const w=ctx.canvas.width,h=ctx.canvas.height,x=flow.axis==='x'
 ctx.fillStyle='#0c131d';ctx.fillRect(0,0,w,h)
 if(demo<0&&input.width&&frames)ctx.drawImage(input,0,0,w,h)
 else{
  ctx.strokeStyle='#1d2b39';ctx.lineWidth=1
  for(let i=1;i<16;i++){ctx.beginPath();ctx.moveTo(i*w/16,0);ctx.lineTo(i*w/16,h);ctx.moveTo(0,i*h/16);ctx.lineTo(w,i*h/16);ctx.stroke()}
 }
 ctx.font='bold 17px sans-serif'
 if(demo>=0){
  for(const k of historyPaths){
   if(stamp-k.t>=60||k.path.length<2)continue
   ctx.strokeStyle=k.person?'#62d6ff66':'#b1fa1466';ctx.beginPath()
   k.path.forEach(([u,v])=>ctx.lineTo(u*w,v*h));ctx.stroke()
  }
 }
 for(const k of active){
  const color=k.person?'#62d6ff':'#b1fa14'
  ctx.fillStyle=ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath()
  k.path.forEach(([u,v])=>ctx.lineTo(u*w,v*h));ctx.stroke()
  const l=(k.x-k.w/2)*w,top=(k.y-k.h)*h
  ctx.strokeRect(l,top,k.w*w,k.h*h);ctx.fillText('#'+k.id,l,Math.max(18,top-4))
 }
 for(const [n,pos,color] of [['A',flow.a,'#fff'],['B',flow.b,'#ffca72']]){
  ctx.strokeStyle=ctx.fillStyle=color;ctx.setLineDash([9,7]);ctx.beginPath()
  ctx.moveTo(x?pos*w:0,x?0:pos*h);ctx.lineTo(x?pos*w:w,x?h:pos*h);ctx.stroke();ctx.setLineDash([])
  ctx.fillText(n,x?pos*w+5:10,x?25:pos*h-7)
 }
 const events=flow.events.filter(e=>stamp-e.t<60),speeds=flow.speeds.filter(e=>stamp-e.t<60).map(e=>e.speed).sort((a,b)=>a-b)
 for(const person of [false,true]){
  const arr=events.filter(e=>e.person===person),neg=arr.filter(e=>e.side<0).length
  text(person?'walkers':'cars',demo===0&&person?'–':arr.length)
  text(person?'walkDir':'carDir',demo===0&&person?'未分析行人':(x?'← ':'↑ ')+neg+(x?'　→ ':'　↓ ')+(arr.length-neg))
 }
 const i=Math.floor(speeds.length/2)
 text('speed',speeds.length?Math.round((speeds[i]+speeds[Math.floor((speeds.length-1)/2)])/2):'–')
 text('speedN',!flow.meters?'未校準':speeds.length?'km/h · '+speeds.length+' 車':'等待完整軌跡')
 text('elapsed','近 '+Math.min(60,stamp).toFixed(1)+' 秒')
 text('types','此幀　'+types.map((n,j)=>n+' '+(demo===0&&j===4?'–':active.filter(k=>k.j===j).length)).join(' · '))
 text('quality',frames+' 幀 · '+(stamp>0?((frames-1)/stamp).toFixed(1):'–')+' FPS · 追蹤中斷 '+flow.breaks+' 次'+(flow.breaks?'，統計可能漏計':'')+(frames>3&&stamp>0&&(frames-1)/stamp<3?' · 取樣偏低，快速移動容易漏計':''))
 renderBins()
 $('export').disabled=!frames
}
function step(t,boxes){
 stamp=t;active=flow.step(t,boxes);frames++
 if(demo>=0)for(const k of active)if(!historyPaths.includes(k))historyPaths.push(k)
 lastFrameAt=Date.now()
}
function finish(){
 job++;clearTimeout(timer);worker?.terminate();worker=null
 stream?.getTracks().forEach(t=>t.stop());stream=null
 vid.pause();vid.srcObject=null;vid.removeAttribute('src');vid.load()
 if(objectUrl)URL.revokeObjectURL(objectUrl)
 objectUrl=null;running=false;$('stop').disabled=true
}
function stop(message){finish();text('status',message)}
$('stop').onclick=()=>stop('已停止，保留本次統計。')
window.addEventListener('pagehide',finish)
function config(){
 text('av',$('a').value+'%');text('bv',$('b').value+'%')
 $('meters').disabled=demo>=0
 $('replay').hidden=demo<0
}
function size(w,h){ctx.canvas.width=960;ctx.canvas.height=Math.round(960*h/w)}
function showDemo(n,replay=false,defaults=true){
 finish();archive=[];demo=n
 if(defaults){
  $('axis').value=n?'x':'y';$('a').value=50;$('b').value=72;$('meters').value=''
 }
 config();reset();text('warn','')
 text('name',n?'行人範例 · 歷史軌跡':'木柵隧道 · 歷史軌跡')
 size(n?768:352,n?576:240)
 if(!examples){text('status','尚未載入範例');return}
 const rows=examples[n]
 function done(){text('status','已分析 '+stamp.toFixed(1)+' 秒 · 顯示最後一幀與近期過線統計');$('stop').disabled=true}
 if(!replay){for(const row of rows)step(...row);render();done();return}
 let i=0;$('stop').disabled=false
 const tick=()=>{
  step(...rows[i]);render();text('status','重播歷史軌跡')
  if(++i<rows.length)timer=setTimeout(tick,(rows[i][0]-stamp)*1000)
  else done()
 }
 tick()
}
$('road').onclick=()=>showDemo(0)
$('people').onclick=()=>showDemo(1)
$('replay').onclick=()=>showDemo(demo,true,false)
function valid(){
 const ok=+$('b').value-+$('a').value>=6&&$('meters').checkValidity()
 text('warn',ok?'':'B 線須比 A 線大至少 6%，距離請留白或填 1–500 公尺。')
 return ok
}
for(const id of ['a','b','axis','meters'])$(id).oninput=()=>{
 config();text('warn','套用後更新線位與計數。')
}
$('apply').onclick=()=>{
 if(!valid())return
 if(demo>=0)showDemo(demo,false,false)
 else if(archive.length){
  reset()
  for(const [t,boxes] of archive)step(t,boxes)
  render();text('status','已依新設定重算影片軌跡。')
 }else if(running){reset();render()}
 else text('warn','請重新選擇影片或分享分頁。')
}
async function run(file){
 finish();archive=[];const token=job;demo=-1;config();$('meters').value=''
 reset();render();if(!valid())return
 $('stop').disabled=false
 text('name',file?'本機影片':'分享分頁')
 text('status',file?'讀取影片中':'請選擇只含單一鏡頭的瀏覽器分頁')
 const error=e=>{if(job===token)stop('無法分析 · '+e)}
 try{
  if(file)vid.src=objectUrl=URL.createObjectURL(file)
  else{
   if(!navigator.mediaDevices?.getDisplayMedia)throw Error('此瀏覽器不支援分頁分享，可改用影片。')
   const media=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser'},audio:false,selfBrowserSurface:'exclude',monitorTypeSurfaces:'exclude'})
   if(job!==token){media.getTracks().forEach(t=>t.stop());return}
   stream=media;const track=media.getVideoTracks()[0]
   if(track.getSettings().displaySurface!=='browser')throw Error('請只分享瀏覽器分頁。')
   track.onended=()=>{if(job===token)stop('分享已結束。')}
   vid.srcObject=media
  }
  await vid.play()
  if(token!==job)return
  if(file){vid.pause();if(!Number.isFinite(vid.duration)||vid.duration<=0)throw Error('無法讀取片長。')}
  const ratio=Math.min(1,1280/Math.max(vid.videoWidth,vid.videoHeight))
  input.width=Math.round(vid.videoWidth*ratio);input.height=Math.round(vid.videoHeight*ratio)
  size(input.width,input.height);render()
  const engine=worker=new Worker('detect.js')
  text('status','載入 YOLOX 模型中…')
  engine.onerror=e=>error(e.message||'模型載入失敗')
  let time=0,origin=0,sourceTime=0,currentFlow
  async function next(){
   try{
    if(token!==job)return
    if(file){
     if(sourceTime>=vid.duration){stop('影片分析完成 · 依影片時間每秒取樣 5 幀');return}
     await new Promise((resolve,reject)=>{
      vid.onseeked=resolve;vid.onerror=()=>reject('無法解碼影片');vid.currentTime=sourceTime
     })
    }else{
     sourceTime=await new Promise(resolve=>vid.requestVideoFrameCallback((now,meta)=>resolve(meta.mediaTime)))
    }
    if(token!==job)return
    if(!frames)origin=sourceTime
    time=sourceTime-origin;currentFlow=flow
    raw.drawImage(vid,0,0,input.width,input.height)
    const bitmap=await createImageBitmap(input)
    if(token!==job){bitmap.close();return}
    engine.postMessage(bitmap,[bitmap])
   }catch(e){error(e.message||e)}
  }
  engine.onmessage=({data})=>{
   if(token!==job)return
   if(data.error){error(data.error);return}
   running=true
   if(data.boxes&&(file||currentFlow===flow)&&(!frames||time>stamp)){
    if(file)archive.push([time,data.boxes])
    step(time,data.boxes);render()
    text('status',file?'分析進度 '+Math.round(sourceTime/vid.duration*100)+'% · 依影片時間計算':'分頁分析中 · 依擷取時間估計，請保持原速及固定視角')
   }
   if(file&&data.boxes)sourceTime=Math.round((sourceTime+.2)*10)/10
   next()
  }
  engine.postMessage(null)
 }catch(e){error(e.name==='NotAllowedError'?'未取得分享授權。':e.message)}
}
$('share').onclick=()=>run()
$('file').onchange=e=>{const f=e.target.files[0];if(f)run(f);e.target.value=''}
$('export').onclick=()=>{
 const rows=[['秒','軌跡ID','類別','方向','估算km/h','校準公尺','物件類型','先過線秒','後過線秒','兩線耗時秒','A線百分比','B線百分比']]
 for(const e of flow.events){
  const s=e.measurement
  rows.push([e.t.toFixed(2),e.id,e.person?'行人':'車輛',flow.axis==='x'?(e.side>0?'右':'左'):(e.side>0?'下':'上'),s?s.speed.toFixed(1):'',flow.meters||'',types[e.kind],s?s.first.toFixed(3):'',s?s.t.toFixed(3):'',s?s.seconds.toFixed(3):'',Math.round(flow.a*100),Math.round(flow.b*100)])
 }
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));link.download='TW-Cam-flow.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
setInterval(()=>{
 if(stream&&running&&frames&&Date.now()-lastFrameAt>3500)text('status','超過 3 秒未收到新影格，顯示上次結果。')
},1000)
config();reset()
fetch('examples.json').then(r=>r.json()).then(data=>{examples=data;if(demo>=0)showDemo(demo)}).catch(()=>text('status','範例載入失敗，請重新整理。'))
