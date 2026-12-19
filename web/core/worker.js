import {loadEngine} from './engine.js'
import {asset} from './wasm.js'
import {Session} from './session.js'
import {identify} from './opening.js'

const mutable=new Set(['start','retry','ticket','close','refill','leave','relocate','follow','reset','undo'])
let session,abort

self.onmessage=async({data})=>{
  if (data.cancel) { abort?.abort(); return }
  const {id,req}=data
  try {
    if (req.op==='boot') {
      const [engine,example]=await Promise.all([loadEngine(),asset('../example.json','json')])
      session=new Session(engine,example)
      const restored=session.restore(req.log??[])
      self.postMessage({id,result:{state:session.display(),restored}})
      return
    }
    if (req.op==='start') {
      abort=new AbortController()
      // The practice button uses a verified fixture, so the walkthrough
      // remains instant on a phone. Manually entered boards always scan.
      if (req.practice && req.text==='061301513525') {
        req.seeds=[-2106130515,1976728501]
        req.device='練習用の照合記録'
      } else {
        let last=-Infinity
        const progress=status=>{
          if (performance.now()-last>120 || status.done===status.total || !status.done) {
            last=performance.now()
            self.postMessage({id,status})
          }
        }
        Object.assign(req,await identify(req.text,{signal:abort.signal,progress}))
      }
    }
    const result=await session.action(req)
    self.postMessage({id,result,log:mutable.has(req.op)?session.log:undefined})
  } catch (error) {
    self.postMessage({id,error:abort?.signal.aborted?'照合を中止しました。入力した注文は残っています。':error.message})
  } finally { abort=null }
}
