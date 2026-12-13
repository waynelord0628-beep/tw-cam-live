importScripts('ort.wasm.min.js')
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('.',location.href).href
let session
const size=416,area=size*size,classes=[2,3,5,7,0]
const canvas=new OffscreenCanvas(size,size),ctx=canvas.getContext('2d',{willReadFrequently:true})
function decode(pred,w,h){
 const boxes=[]
 let offset=0
 for(const stride of [8,16,32]){
  const n=size/stride
  for(let i=0;i<n*n;i++,offset+=85){
   if(pred[offset+4]<.35)continue
   let id=0
   for(let j=1;j<80;j++)if(pred[offset+5+j]>pred[offset+5+id])id=j
   const conf=pred[offset+4]*pred[offset+5+id],kind=classes.indexOf(id)
   if(conf<.35||kind<0)continue
   const x=(pred[offset]+i%n)*stride,y=(pred[offset+1]+Math.floor(i/n))*stride
   const dx=Math.exp(pred[offset+2])*stride/2,dy=Math.exp(pred[offset+3])*stride/2
   const l=Math.max(0,(x-dx)/w),r=Math.min(1,(x+dx)/w),u=Math.max(0,(y-dy)/h),d=Math.min(1,(y+dy)/h)
   if(r>l&&d>u)boxes.push([l,u,r,d,kind,conf])
  }
 }
 const keep=[]
 for(const a of boxes.sort((a,b)=>b[5]-a[5])){
  if(!keep.some(b=>{
   if((a[4]===4)!==(b[4]===4))return false
   const z=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]))
   return z>.5*((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-z)
  }))keep.push(a)
 }
 return keep
}
onmessage=async({data:frame})=>{
 try{
  if(!frame){
   session=await ort.InferenceSession.create('nano.onnx',{executionProviders:['wasm']})
   postMessage({ready:true});return
  }
  const ratio=size/Math.max(frame.width,frame.height),w=Math.round(frame.width*ratio),h=Math.round(frame.height*ratio)
  ctx.fillStyle='#727272';ctx.fillRect(0,0,size,size);ctx.drawImage(frame,0,0,w,h);frame.close()
  const rgba=ctx.getImageData(0,0,size,size).data,buf=new Float32Array(area*3)
  for(let i=0;i<area;i++){buf[i]=rgba[i*4];buf[i+area]=rgba[i*4+1];buf[i+area*2]=rgba[i*4+2]}
  const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',buf,[1,3,size,size])})
  postMessage({boxes:decode(out[session.outputNames[0]].data,w,h)})
 }catch(e){postMessage({error:String(e)})}
}

