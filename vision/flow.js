'use strict'
// Boxes are normalized left, top, right, bottom, category and confidence.
class Flow {
 constructor({axis='y',a=.50,b=.72,meters=0}={}){
  Object.assign(this,{axis,a,b,meters})
  this.tracks=[];this.events=[];this.speeds=[];this.seen=0;this.breaks=0;this.duration=0
 }
 step(t,boxes){
  const dt=t-this.last
  if(dt<=0||dt>1.25){this.tracks=[];this.breaks++}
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
    if(delta>.55)k.marks={}
   }
   k.hits++
   for(const [key,line] of [['a',this.a],['b',this.b]]){
    const pos=p[this.axis],side=pos>line+.005?1:pos<line-.005?-1:0
    if(!side)continue
    const prev=k.sides[key]
    if(prev&&prev.side!==side&&t-prev.t<=.65){
     const stamp=prev.t+(t-prev.t)*(line-prev.pos)/(pos-prev.pos)
     if(key==='a'&&!k.counted){
      k.counted=true;this.events.push({t:stamp,person:p.person,side,id:k.id})
     }
     const first=side>0?'a':'b'
     if(key===first)k.marks={side,stamp,hits:k.hits}
     else if(!p.person&&this.meters>0&&this.b-this.a>=.06&&k.marks.side===side&&!k.measured){
      const seconds=stamp-k.marks.stamp
      const speed=3.6*this.meters/seconds
      if(k.hits-k.marks.hits>=2&&seconds>=.4&&seconds<=30&&speed>=1&&speed<=180){
       this.speeds.push({t:stamp,speed,id:k.id,side});k.measured=true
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
