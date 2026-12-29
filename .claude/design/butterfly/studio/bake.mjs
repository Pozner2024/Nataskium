// Run from the composition folder with node ../bake.mjs after changing the static mesh.
import {readFileSync,existsSync} from 'node:fs'
import {runInThisContext} from 'node:vm'
import sharp from 'sharp'

const paths=['models','motion','botany','desks','library','finale','geometry']
const source=paths.filter(key=>existsSync(key+'.js')).map(key=>readFileSync(key+'.js','utf8')).join('\n')
const globals='const {abs,min,max,sin,cos,PI}=Math, TAU=2*PI;'
const {vertices}=runInThisContext(globals+source+'\nbuildClassroom()')
const width=960,height=1280,perMeter=128
const samples=144
const light=Buffer.alloc(width*height*3)
const depth=new Float32Array(width*height)
const sum=new Float32Array(width*height)
const {min,max,sin,cos,sqrt,ceil,floor,exp}=Math

// Each cosine-weighted direction projects all the static triangles onto the receiver.
// The nearest blocker wins. The distance weighting keeps distant walls from blacking out the room.
function raster(ax,ay,az,bx,by,bz,cx,cy,cz){
  if(by<ay){[ay,by]=[by,ay];[ax,bx]=[bx,ax];[az,bz]=[bz,az]}
  if(cy<ay){[ay,cy]=[cy,ay];[ax,cx]=[cx,ax];[az,cz]=[cz,az]}
  if(cy<by){[by,cy]=[cy,by];[bx,cx]=[cx,bx];[bz,cz]=[cz,bz]}
  const y0=max(0,ceil(ay)),y1=min(height,ceil(cy))
  if(y1<=y0)return
  const slope=(cx-ax)/(cy-ay),dz=(cz-az)/(cy-ay)
  const across=bx-ax-slope*(by-ay)
  if(Math.abs(across)<1e-5)return
  const dx=(bz-az-dz*(by-ay))/across
  const top=(bx-ax)/(by-ay),bottom=(cx-bx)/(cy-by)
  for(let y=y0;y<y1;y++){
    const from=ax+slope*(y-ay)
    const to=y<by?ax+top*(y-ay):bx+bottom*(y-by)
    const x0=max(0,ceil(min(from,to))),x1=min(width,ceil(max(from,to)))
    let d=az+dz*(y-ay)+(x0-from)*dx
    for(let i=y*width+x0,end=y*width+x1;i<end;i++,d+=dx){
      if(d<depth[i]&&d>0)depth[i]=d
    }
  }
}

function gather(channel){
  const output=[]
  const wall=channel===2
  for(let t=0;t<vertices.length;t+=27){
    const material=vertices[t+8]
    if(material===4||material===19)continue
    const z=vertices[t+2]
    const level=channel===0?.0001:z>6.7?.8727:.7952
    const face=[]
    for(let a=t;a<t+27;a+=9){
      const x=vertices[a],y=vertices[a+1],z=vertices[a+2]
      const h=wall?8.7-z:y-level
      face.push((x+3.75)*perMeter-.5,(wall?y:z+1.3)*perMeter-.5,h)
    }
    if(max(face[2],face[5],face[8])<0)continue
    if(wall&&max(face[2],face[5],face[8])<.31)continue
    if(min(face[2],face[5],face[8])>[2.8,1.8,2.4][channel])continue
    output.push(...face)
  }
  return new Float32Array(output)
}

function bake(channel){
  const faces=gather(channel)
  const range=[1.06,.39,.61][channel]
  sum.fill(0)
  let total=0
  for(let s=0;s<samples;s++){
    const theta=s*2.39996323
    const r=sqrt((s+.5)/samples),h=sqrt(1-r*r)
    const x=r*cos(theta),y=r*sin(theta)
    const du=-perMeter*x/h,dv=-perMeter*y/h
    const weight=.78+1.7*max(0,-x)
    const scale=1/(range*h)
    depth.fill(100)
    total+=weight
    for(let j=0;j<faces.length;j+=9){
      const a=faces[j+2],b=faces[j+5],c=faces[j+8]
      raster(faces[j]+a*du,faces[j+1]+a*dv,a,
        faces[j+3]+b*du,faces[j+4]+b*dv,b,
        faces[j+6]+c*du,faces[j+7]+c*dv,c)
    }
    for(let j=0;j<depth.length;j++){
      if(depth[j]<99)sum[j]+=weight*exp(-depth[j]*scale)
    }
  }
  for(let j=0;j<sum.length;j++)light[j*3+channel]=Math.round(255*min(1,sum[j]/total))
  console.log(['floor','desks','wall'][channel],faces.length/9,'triangles')
}
for(const channel of [0,1,2])bake(channel)
await sharp(light,{raw:{width,height,channels:3}}).blur(.84).png({compressionLevel:9}).toFile('ambient.png')
