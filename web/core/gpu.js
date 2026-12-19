import {asset} from './wasm.js'

const BLOCK=2**20, BYTES=257*4

// One submit and bounded readback at a time. Wait for mapAsync so an adapter
// reset, lost device or validation error cannot silently look like zero hits.
export async function openGPU({allowSoftware=false}={}) {
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
  if (!adapter || (!allowSoftware && (adapter.isFallbackAdapter||adapter.info?.isFallbackAdapter)))
    throw Error('ハードウェアのWebGPUを利用できません。')
  const code=await asset('opening.wgsl','text')
  const device=await adapter.requestDevice()
  let failure
  device.lost.then(reason=>{ failure=Error(reason.message||'GPUとの接続が切れました。') })
  device.addEventListener('uncapturederror',e=>{ failure=e.error })
  try {
    const pipeline=await device.createComputePipelineAsync({
      layout:'auto', compute:{module:device.createShaderModule({code}),entryPoint:'main'}
    })
    const U=GPUBufferUsage
    const inputs=device.createBuffer({size:56,usage:U.STORAGE|U.COPY_DST})
    const hits=device.createBuffer({size:BYTES,usage:U.STORAGE|U.COPY_SRC|U.COPY_DST})
    const read=device.createBuffer({size:BYTES,usage:U.COPY_DST|U.MAP_READ})
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
      entries:[inputs,hits].map((buffer,binding)=>({binding,resource:{buffer}}))})
    async function check(order,first,size) {
      if (failure) throw failure
      if (size<1 || size>2**26 || first<0 || first+size>2**32 || !/^[0-6]{12}$/.test(order))
        throw Error('照合範囲が不正です。')
      device.pushErrorScope('validation')
      device.queue.writeBuffer(inputs,0,new Uint32Array([first,size,...order]))
      const encoder=device.createCommandEncoder()
      encoder.clearBuffer(hits)
      const pass=encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0,group)
      pass.dispatchWorkgroups(Math.ceil(Math.min(size,BLOCK)/128),Math.ceil(size/BLOCK))
      pass.end()
      encoder.copyBufferToBuffer(hits,0,read,0,BYTES)
      device.queue.submit([encoder.finish()])
      const validation=device.popErrorScope()
      await read.mapAsync(GPUMapMode.READ)
      const [n,...found]=new Int32Array(read.getMappedRange())
      read.unmap()
      const err=await validation
      if (failure||err||n<0) throw failure||err||Error('GPUの読み出しに失敗しました。')
      if (n<=256) return found.slice(0,n)
      const half=Math.floor(size/2)
      return [...await check(order,first,half),...await check(order,first+half,size-half)]
    }
    return {check,close:()=>device.destroy()}
  } catch (error) {
    device.destroy()
    throw error
  }
}
