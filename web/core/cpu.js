import {reactor} from './wasm.js'

let scanner
export function scan(w,order,first,size) {
  if (size<1 || size>2**26 || first<0 || first+size>2**32 || !/^[0-6]{12}$/.test(order))
    throw Error('照合範囲が不正です。')
  const cells=new Int32Array(w.memory.buffer,w.scratch(),268)
  for (let i=0;i<12;i++) cells[i]=Number(order[i])
  const n=w.scan(first,size)
  if (n>=0) return Array.from(cells.subarray(12,12+n))
  const half=Math.floor(size/2)
  return [...scan(w,order,first,half),...scan(w,order,first+half,size-half)]
}

if (typeof self!=='undefined' && typeof document==='undefined') {
  self.onmessage=async({data:{module,order,first,size}})=>{
    try {
      if (!scanner) scanner=await reactor(module)
      self.postMessage({hits:scan(scanner,order,first,size)})
    } catch (error) { self.postMessage({error:error.message}) }
  }
}
