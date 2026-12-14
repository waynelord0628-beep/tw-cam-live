'use strict'
// Boxes are normalized left, top, right, bottom, category and confidence.
class Flow {
 constructor({axis='y',a=.50,b=.72,meters=0}={}){
  Object.assign(this,{axis,a,b,meters})
  this.tracks=[];this.events=[];this.speeds=[];this.seen=0;this.breaks=0;this.duration=0;this.gaps=[];this.samples=[]
 }
 series(end=this.last){
  if(!Number.isFinite(end))return []
  const start=Math.max(0,Math.ceil(end/10)-6)*10,bins=[]
  for(let t=start;t<end;t+=10){
   const right=Math.min(end,t+10)
   const inBin=v=>v>=t&&(v<right||(v===right&&right===end))
   const events=this.events.filter(e=>inBin(e.t))
   const count=this.samples.filter(inBin).length
   const gap=this.gaps.some(([from,to])=>from<right&&to>t)
   const cars=events.filter(e=>!e.person).length
   const speeds=this.speeds.filter(e=>inBin(e.t)).map(e=>e.speed).sort((a,b)=>a-b)
   const mid=speeds.length>>1
   bins.push({start:t,end:right,cars,people:events.length-cars,count,gap,
    speed:speeds.length?(speeds[mid]+speeds[(speeds.length-1)>>1])/2:null})
  }
  return bins
 }
 step(t,boxes){
  if(!Number.isFinite(t)||t<0||(this.last!==undefined&&t<=this.last))return []
  const dt=t-this.last
  this.samples.push(t)
  if(dt>.85){this.tracks=[];this.breaks++;this.gaps.push([this.last,t])}
  else if(dt>0)this.duration+=dt
  this.last=t
  this.tracks=this.tracks.filter(k=>t-k.t<=.85)
  const pts=boxes.map(([l,u,r,d,j,c])=>({x:(l+r)/2,y:d,w:r-l,h:d-u,j,c,person:j===4}))
  const pairs=[],assigned=[],used=new Set()
  for(const k of this.tracks)pts.forEach((p,i)=>{
   if(p.person!==k.person)return
   const delta=t-k.t,w=Math.max(.018,(p.w+k.w)/2),h=Math.max(.025,(p.h+k.h)/2)
   const scale=Math.max(p.w/k.w,k.w/p.w,p.h/k.h,k.h/p.h)
   if(scale>2.7)return
   const dist=Math.hypot((p.x-k.x)/w,(p.y-k.y)/h)
   const err=Math.hypot((p.x-k.x-k.vx*delta)/w,(p.y-k.y-k.vy*delta)/h)
   if(Math.min(dist,err)<1.15+delta&&dist<3.3)pairs.push([.75*err+.25*dist+.4*Math.log(scale)+delta*.4,k,i])
  })
  pairs.sort((a,b)=>a[0]-b[0])
  for(const [,k,i] of pairs)if(!used.has(k)&&!assigned[i]){assigned[i]=k;used.add(k)}
  const active=pts.map((p,i)=>{
   let k=assigned[i]
   if(!k){
    k={...p,t,id:++this.seen,vx:0,vy:0,path:[],hits:0,marks:{},sides:{}}
    this.tracks.push(k)
   }else{
    const delta=t-k.t
    k.vx=.65*(p.x-k.x)/delta+.35*k.vx;k.vy=.65*(p.y-k.y)/delta+.35*k.vy
    if(delta>.55){k.marks={};k.sides={}}
    if(k.marks.side&&k.marks.side*(p[this.axis]-k[this.axis])<-.02)k.marks={}
   }
   k.hits++
   for(const [key,line] of [['a',this.a],['b',this.b]]){
    const pos=p[this.axis],side=pos>line+.005?1:pos<line-.005?-1:0
    if(!side)continue
    const prev=k.sides[key]
    if(prev&&prev.side!==side&&t-prev.t<=.65){
     const stamp=prev.t+(t-prev.t)*(line-prev.pos)/(pos-prev.pos)
     if(key==='a'&&!k.counted){
      k.counted=true;k.event={t:stamp,person:p.person,side,id:k.id,kind:p.j}
      this.events.push(k.event)
     }
     const first=side>0?'a':'b'
     if(key===first)k.marks={side,stamp,hits:k.hits}
     else if(!p.person&&k.event?.side===side&&k.event.t===(side>0?k.marks.stamp:stamp)&&this.meters>=1&&this.meters<=500&&this.b-this.a>=.06-1e-9&&k.marks.side===side&&!k.measured){
      const seconds=stamp-k.marks.stamp
      const speed=3.6*this.meters/seconds
      if(k.hits-k.marks.hits>=2&&seconds>=.4&&seconds<=30&&speed>=1&&speed<=180){
       const observation={t:stamp,speed,id:k.id,side,seconds,first:k.marks.stamp}
       this.speeds.push(observation);k.event.measurement=observation;k.measured=true
      }
     }
    }
    k.sides[key]={pos,t,side}
   }
   Object.assign(k,p,{t});k.path.push([p.x,p.y]);if(k.path.length>12)k.path.shift()
   return k
  })
  return active
 }
}
if(typeof module!=='undefined')module.exports=Flow
