// Derive a compact transparent sprite atlas from our own generated textbook art.
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
const root=new URL('butterfly-return/',import.meta.url)
const file=n=>fileURLToPath(new URL(n,root))
const crops=[
 [49,78,351,236], [425,91,299,208],
 [39,335,355,231], [403,340,335,224],
 [43,588,350,252], [405,605,332,222],
 [812,80,303,207], [1194,80,307,211],
 [808,340,319,204], [1194,340,306,206],
 [812,607,310,222]
]
const tile=224,rows=3,columns=4
function removePaper(data,w,h){
 const n=w*h,solid=new Uint8Array(n)
 for(let i=0;i<n;i++){
  const j=i*4,[r,g,b]=data.subarray(j,j+3), luminance=.299*r+.587*g+.114*b
  solid[i]=luminance<211||r<222||g<207||b<173||Math.abs(r-g-12)>26||Math.abs(g-b-18)>29?1:0
 }
 // Close 1px contour gaps before flood-filling the outside, so pale wings are retained.
 const dilated=new Uint8Array(n), closed=new Uint8Array(n)
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let k=y*w+x;dilated[k]=solid[k]||solid[k-1]||solid[k+1]||solid[k-w]||solid[k+w]}
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let k=y*w+x;closed[k]=dilated[k]&&dilated[k-1]&&dilated[k+1]&&dilated[k-w]&&dilated[k+w]}
 const outside=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0
 function add(k){if(k>=0&&k<n&&!outside[k]&&!closed[k]){outside[k]=1;queue[tail++]=k}}
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x)}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1)}
 while(head<tail){const k=queue[head++];if(k%w)add(k-1);if(k%w<w-1)add(k+1);add(k-w);add(k+w)}
 // Keep only the largest figure, not the disconnected printed figure number.
 const seen=new Uint8Array(n);let best=[]
 for(let i=0;i<n;i++){if(outside[i]||seen[i])continue;let c=[i];seen[i]=1;for(let j=0;j<c.length;j++){let k=c[j];for(const u of [k%w?k-1:-1,k%w<w-1?k+1:-1,k-w,k+w])if(u>=0&&u<n&&!outside[u]&&!seen[u]){seen[u]=1;c.push(u)}}if(c.length>best.length)best=c}
 const keep=new Uint8Array(n);for(const k of best)keep[k]=1
 for(let i=0;i<n;i++)data[i*4+3]=keep[i]?255:0
 return data
}
const items=[]
const maskAtlas=Buffer.alloc(1536*896*4)
for (const [i,[left,top,width,height]] of crops.entries()){
 const {data,info}=await sharp(file('textbook.png')).extract({left,top,width,height}).ensureAlpha().raw().toBuffer({resolveWithObject:true})
 const pixels=removePaper(data,width,height)
 if(i===6){
  // The cabbage white's pale wing is almost the same color as the paper.
  // Trace only its actual silhouette so the complete wings survive color keying.
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="303" height="207" viewBox="0 0 606 414"><path fill="white" d="M288 185 C253 117 168 41 74 23 C25 12 13 24 16 81 C19 131 25 190 51 208 C72 225 110 221 135 220 C88 232 50 267 56 317 C60 357 101 398 163 406 C223 420 268 348 288 275 L290 328 Q300 369 309 328 L315 270 C344 343 377 410 434 405 C496 397 541 362 546 316 C551 267 515 233 470 219 C492 221 529 225 553 207 C578 187 584 123 587 80 C592 24 579 12 533 25 C442 44 352 115 316 184 Q303 156 288 185Z"/><path d="M292 172 Q269 104 229 47 M308 170 Q332 105 376 47" fill="none" stroke="white" stroke-width="4" stroke-linecap="round"/></svg>`
  const mask=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer()
  for(let n=0;n<width*height;n++)pixels[n*4+3]=Math.max(pixels[n*4+3],mask[n*4+3])
 }
 // Slightly expand the alpha silhouette, then feather its outer border. Labels stay printed.
 const silhouette=Buffer.alloc(width*height)
 for(let n=0;n<width*height;n++){
   const x=n%width,y=Math.floor(n/width),j=n*4
   const label=y>height-21&&Math.abs(x-width*.5)<width*.16
   const dark=pixels[j]<219||pixels[j+1]<203||pixels[j+2]<165
   silhouette[n]=Math.max(pixels[j+3],!label&&dark?255:0)
 }
 const expanded=Buffer.alloc(width*height)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   let max=0;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)if(x+dx>=0&&x+dx<width&&y+dy>=0&&y+dy<height)max=Math.max(max,silhouette[(y+dy)*width+x+dx])
   expanded[y*width+x]=max
 }
 const blurred=await sharp(expanded,{raw:{width,height,channels:1}}).blur(1.05).extractChannel(0).raw().toBuffer()
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const k=((top+y)*1536+left+x)*4
   maskAtlas[k]=(i+1)*20;maskAtlas[k+1]=0;maskAtlas[k+2]=0;maskAtlas[k+3]=blurred[y*width+x]
 }
 const cut=await sharp(pixels,{raw:{width,height,channels:4}}).resize(tile-12,tile-12,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer()
 items.push({input:cut,left:(i%columns)*tile+6,top:Math.floor(i/columns)*tile+6})
}
const red=await sharp(file('wings.png')).resize(tile-12,tile-12,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer()
items.push({input:red,left:3*tile+6,top:2*tile+6})
await sharp({create:{width:tile*columns,height:tile*rows,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(items).webp({quality:92,alphaQuality:100}).toFile(file('butterfly-sprites.webp'))
await sharp(file('materials.png')).extract({left:8,top:8,width:590,height:590}).resize(384,384).webp({quality:86}).toFile(file('activity-paper.webp'))
await sharp(maskAtlas,{raw:{width:1536,height:896,channels:4}}).resize(768,448,{kernel:'nearest'}).png({compressionLevel:9}).toFile(file('book-sprite-mask.png'))
console.log('12 sprites and indexed page mask')
