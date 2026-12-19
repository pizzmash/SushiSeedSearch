const storage='sushi-seed-search.v1'
let worker,next=0
const pending=new Map()
let saved={}
try { saved=JSON.parse(localStorage.getItem(storage))||{} } catch { /* Optional storage. */ }

export function preferences(defaults) {
  const settings={...defaults}
  for (const [key,v] of Object.entries(defaults)) {
    const value=saved.settings?.[key]
    if (typeof v==='boolean' && typeof value==='boolean' ||
        typeof v==='number' && Number.isInteger(value) && value>=0 && value<=99999 ||
        key==='scope' && ['none','start','game'].includes(value)) settings[key]=value
  }
  return settings
}

export function save(settings,practice,log=saved.log) {
  saved={settings:{...settings},practice,log}
  try {
    localStorage.setItem(storage,JSON.stringify(saved))
    return true
  } catch { return false }
}

export function cancelScan() { worker?.postMessage({cancel:true}) }
export function send(req,progress) {
  if (!worker) {
    worker=new Worker(new URL('./core/worker.js',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      const job=pending.get(data.id)
      if (!job) return
      if (data.status) return job.progress?.(data.status)
      pending.delete(data.id)
      if (data.error) job.reject(Error(data.error))
      else job.resolve(data)
    }
    worker.onerror=()=>{
      for (const job of pending.values()) job.reject(Error('計算処理を開始できません。ページを再読み込みしてください。'))
      pending.clear()
      worker.terminate()
      worker=null
    }
  }
  if (req.op==='boot') req.log=saved.log
  const id=++next
  return new Promise((resolve,reject)=>{
    pending.set(id,{resolve,reject,progress})
    worker.postMessage({id,req})
  })
}
