// A pasted screenshot is inspected in local canvas memory only. Never send or
// persist the image, and never advance an observation on behalf of the player.
const purple=[167,72,173]
const cellWidth=32,cellHeight=26
function canvas(w,h) {
  const c=document.createElement('canvas')
  c.width=w
  c.height=h
  return c.getContext('2d',{willReadFrequently:true})
}

// Find connected regions of the order background, excluding its dark outline.
// Four equally spaced regions survive a crop, window border, or display scaling.
function panels({width:w,height:h,data}) {
  const size=w*h, pixels=new Uint8Array(size)
  for(let i=0,j=0;i<size;i++,j+=4) {
    const r=data[j],g=data[j+1],b=data[j+2]
    if(b>=60&&b<210&&Math.abs(r-b)<20&&Math.abs(g-0.42*b)<14) pixels[i]=1
  }
  const queue=new Uint32Array(size), groups=[]
  for(let root=0;root<size;root++) {
    if(!pixels[root]) continue
    queue[0]=root
    pixels[root]=0
    let len=1,x0=w,x1=0,y0=h,y1=0,sum=0
    for(let k=0;k<len;k++) {
      const p=queue[k],y=Math.floor(p/w),x=p-y*w
      x0=Math.min(x0,x); x1=Math.max(x1,x)
      y0=Math.min(y0,y); y1=Math.max(y1,y)
      sum+=data[p*4+2]
      if(x&&pixels[p-1]) {pixels[p-1]=0; queue[len++]=p-1}
      if(x<w-1&&pixels[p+1]) {pixels[p+1]=0; queue[len++]=p+1}
      if(y&&pixels[p-w]) {pixels[p-w]=0; queue[len++]=p-w}
      if(y<h-1&&pixels[p+w]) {pixels[p+w]=0; queue[len++]=p+w}
    }
    const width=x1-x0+1, height=y1-y0+1
    if(width<68||height<width*.23||height>width*.55||len<width*width*.09) continue
    groups.push({x:(x0+x1+1)/2,y:y1+1,width,light:sum/len/purple[2]})
  }
  const matches=[]
  groups.sort((a,b)=>a.x-b.x)
  for(const first of groups) {
    const row=groups.filter(g=>Math.abs(g.width-first.width)<first.width*.065&&
        Math.abs(g.y-first.y)<first.width*.035&&g.x>=first.x)
    if(row.length<4) continue
    const period=(row[3].x-first.x)/3
    if(Math.abs(period/first.width-1.12)>.07||
        row.slice(0,4).some((g,i)=>Math.abs(g.x-first.x-period*i)>period*.03)) continue
    matches.push({row:row.slice(0,4),period})
  }
  if(matches.length!==1) throw new Error('4皿を見つけられません。紫の注文枠が横に4つ並び、すべて見えている画像を使ってください。')
  return matches[0]
}

// Nine color statistics per fish. No game image, atlas or pixel template is
// embedded. The top and bottom halves separate nori from rice. The center
// separates tuna/salmon and the two pale fish. Reject ambiguous readings.
const references=[
  [181,73,128,176,82,140,210,93,111],
  [179,95,128,178,100,143,209,134,111],
  [184,134,190,180,126,187,213,202,221],
  [174,111,97,101,65,104,129,114,48],
  [178,87,104,98,65,99,135,89,56],
  [173,88,152,185,117,170,205,139,160],
  [159,96,161,168,99,163,167,132,157]
]

function recognize(ctx,x,y,scale,light,patch) {
  const dx=scale*cellWidth, dy=scale*cellHeight
  patch.drawImage(ctx.canvas,x-dx/2,y-dy/2,dx,dy,0,0,cellWidth,cellHeight)
  const data=patch.getImageData(0,0,cellWidth,cellHeight).data
  const mean=Array(9).fill(0)
  for (let j=0;j<26;j++) for(let i=0;i<32;i++) for(let k=0;k<3;k++) {
    const value=Math.min(255,data[(j*32+i)*4+k]/light)
    mean[(j<13?0:3)+k]+=value/(32*13)
    if (i>=4&&i<27&&j>=5&&j<20) mean[6+k]+=value/(23*15)
  }
  const [best,alt]=references.map((ref,index)=>({
    key:String(index),error:Math.sqrt(ref.reduce((s,v,k)=>s+(mean[k]-v)**2,0)/9)
  })).sort((a,b)=>a.error-b.error)
  return best.error<18 && best.error<alt.error*.82 ? best.key : null
}

export async function readOrders(file) {
  if(!['image/png','image/jpeg','image/webp','image/bmp'].includes(file.type))
    throw new Error('PNG、JPEG、WebP、BMP のゲーム画面を選んでください。')
  if(file.size>32*1024*1024) throw new Error('32 MB 以下のゲーム画面を選んでください。')
  let bitmap
  try {
    bitmap=await createImageBitmap(file)
  } catch {
    throw new Error('画像を開けませんでした。ゲーム画面をもう一度選んでください。')
  }
  const ratio=Math.min(1,1920/bitmap.width,1600/bitmap.height)
  const w=Math.round(bitmap.width*ratio),h=Math.round(bitmap.height*ratio)
  if(w<280||h<25) {
    bitmap.close()
    bitmap.close()
    throw new Error('大きめの画像で、横に並んだ4皿すべてを入れてください。')
  }
  const ctx=canvas(w,h)
  ctx.drawImage(bitmap,0,0,w,h)
  bitmap.close()
  const {row,period}=panels(ctx.getImageData(0,0,w,h))
  const patch=canvas(cellWidth,cellHeight)
  // The order centers are 327 native pixels apart. Adjacent pieces are 84 px apart.
  const result=row.flatMap(g=>[-1,0,1].map(index=>recognize(ctx,
    g.x+index*period*84/327,g.y-period*46/327,period*84/(327*cellWidth),g.light,patch)))
  if(result.includes(null)) throw new Error('判別できないネタがあります。注文がすべて揃った瞬間の画像を使うか、下の絵で入力してください。')
  return result
}
