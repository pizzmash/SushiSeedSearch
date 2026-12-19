import {first,parse} from './rng.js'
import {asset} from './wasm.js'
import {openGPU} from './gpu.js'

const TOTAL=2**32
const CHUNK=2**20

async function cpuScan(order,signal,progress,start,stop) {
  const module=await WebAssembly.compile(await asset('../scan.wasm'))
  const count=Math.min(8,Math.max(1,(navigator.hardwareConcurrency||4)-1),Math.ceil((stop-start)/CHUNK))
  const workers=[],hits=[]
  let next=start,done=0
  const device='CPU · WebAssembly × '+count
  const notify=()=>progress({device,done,total:stop-start})
  notify()
  try {
    await Promise.all(Array.from({length:count},()=>new Promise((resolve,reject)=>{
      const worker=new Worker(new URL('cpu.js',import.meta.url),{type:'module'})
      workers.push(worker)
      let size=0
      function more() {
        if (signal.aborted) return reject(signal.reason)
        if (next>=stop) return resolve()
        size=Math.min(CHUNK,stop-next)
        worker.postMessage({order,first:next,size,module})
        next+=size
      }
      worker.onerror=()=>reject(Error('CPU照合を開始できません。WebAssembly SIMD対応ブラウザで開いてください。'))
      worker.onmessage=({data})=>{
        if (data.error) return reject(Error(data.error))
        hits.push(...data.hits)
        done+=size
        notify()
        more()
      }
      more()
    })))
    return {device,hits}
  } finally { for (const worker of workers) worker.terminate() }
}

async function gpuScan(order,signal,progress,start,stop) {
  const gpu=await openGPU()
  const device='GPU · WebGPU'
  try {
    // A positive control exercises a nonzero offset before the full dispatch.
    const probe=1976728501
    if (!(await gpu.check(first(probe).plates.join(''),probe-12,32)).includes(probe))
      throw Error('GPUの照合結果を検証できません。')
    let block=4*CHUNK
    const hits=[]
    for (let pos=start;pos<stop;) {
      signal.throwIfAborted()
      const size=Math.min(block,stop-pos)
      const t=performance.now()
      hits.push(...await gpu.check(order,pos,size))
      pos+=size
      const ms=performance.now()-t
      if (ms<30 && block<2**26) block*=2
      if (ms>100 && block>CHUNK) block/=2
      progress({device,done:pos-start,total:stop-start})
    }
    return {device,hits}
  } finally { gpu.close() }
}

export async function identify(text,{signal=new AbortController().signal,
    progress=()=>{},start=0,stop=TOTAL,device='auto'}={}) {
  const order=parse(text).join('')
  if (!Number.isInteger(start)||!Number.isInteger(stop)||start<0||start>=stop||stop>TOTAL)
    throw Error('照合範囲を確認してください。')
  for (const p of parse(order)) if (new Set(p).size===1)
    throw Error('1皿に同じネタは2貫までです。注文を確認してください。')
  for (const f of '0123456') if (order.split(f).length>6)
    throw Error('同じネタは4皿の合計で5貫までです。')
  function verify(result) {
    signal.throwIfAborted()
    const seeds=[...new Set(result.hits)].sort((a,b)=>a-b)
    if (seeds.some(s=>(s>>>0)<start||(s>>>0)>=stop||first(s).plates.join('')!==order))
      throw Error('検索結果と初期注文が一致しません。')
    return {device:result.device,seeds}
  }
  if (device!=='cpu') {
    try { return verify(await gpuScan(order,signal,progress,start,stop)) }
    catch (error) {
      signal.throwIfAborted()
      if (device==='gpu') throw error
      // Never combine a partial GPU scan with a CPU scan after a device failure.
    }
  }
  return verify(await cpuScan(order,signal,progress,start,stop))
}
