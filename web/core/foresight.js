import {CLOCK} from './engine.js'

const SAMPLES=Array.from({length:160},(_,i)=>359+(i*6101)%15749)
const REFINEMENT=[4000,4800,5500,9000,12000]
export function compareMetrics(a,b) {
  for (let i=0;i<a.length;i++) if (a[i]!==b[i]) return b[i]-a[i]
  return 0
}

// Each worker owns its own Wasm memory. Keep job order stable when several
// configurations tie, even when their execution times differ considerably.
export function parallelSolver(engine) {
  if (typeof Worker==='undefined') return jobs=>jobs.map(args=>engine.solve(...args))
  const size=Math.min(4,Math.max(1,(navigator.hardwareConcurrency||4)-1))
  const pool=[]
  let timer
  function close() {
    for (const worker of pool) worker.terminate()
    pool.length=0
  }
  return async jobs=>{
    clearTimeout(timer)
    let next=0
    const results=[]
    try {
      await Promise.all(Array.from({length:Math.min(size,jobs.length)},async(_,i)=>{
        const worker=pool[i]??=new Worker(new URL('beam.js',import.meta.url),{type:'module'})
        while (next<jobs.length) {
          const index=next++
          results[index]=await new Promise((resolve,reject)=>{
            worker.onerror=()=>reject(Error('Foresightを起動できません。'))
            worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.value)
            worker.postMessage(jobs[index])
          })
        }
      }))
      timer=setTimeout(close,30000)
      return results
    } catch (error) {
      close()
      throw error
    }
  }
}

export function evaluate(engine,c,plan) {
  const scores=engine.sample(c,plan.moves,[...SAMPLES,CLOCK])
  const points=scores.pop()
  if (points<0 || (plan.source===CLOCK && points!==plan.points)) return null
  const legal=scores.filter(x=>x>=0)
  const counts=new Map()
  for (const points of legal) counts.set(points,(counts.get(points)||0)+1)
  const low=legal.length?Math.min(...legal):0, high=legal.length?Math.max(...legal):0
  const total=legal.reduce((s,v)=>s+v,0)
  return {points,total,verified:legal.length,low:Math.min(low,points),high:Math.max(high,points),
    plan_clock:plan.source,moves:plan.moves,score_counts:[...counts].sort((a,b)=>b[0]-a[0]),
    metrics:[legal.length,total,low,points,high],opening:[],opening_initial:[],demand:[],paces:[]}
}

function select(engine,c,plans,previous) {
  const candidates=[]
  const key=sc=>previous?[sc.verified,sc.low,sc.total,sc.points]:sc.metrics
  for (const plan of plans) {
    if (!plan) continue
    const sc=evaluate(engine,c,plan)
    if (!sc) continue
    if (previous && (sc.points<previous.points||sc.verified<previous.verified||
        sc.low<previous.low||sc.total*previous.verified<previous.total*sc.verified||
        compareMetrics(key(sc),key(previous))>=0)) continue
    candidates.push({plan,sc})
  }
  candidates.sort((a,b)=>compareMetrics(key(a.sc),key(b.sc)))
  for (const {plan,sc} of candidates) {
    const original=engine.play(c,plan.moves,plan.source)
    if (original.points!==plan.points||original.frame!==plan.frame) continue
    if (plan.source!==CLOCK && engine.play(c,plan.moves).points!==sc.points) continue
    return sc
  }
  if (previous) return previous
  throw Error('得点を再現できる手順が見つかりませんでした。')
}

export async function foresight(engine,solve,c,previous=null) {
  const clocks=previous?REFINEMENT:[CLOCK]
  const jobs=clocks.flatMap(t=>engine.variants.map((_,index)=>[c,t,index]))
  return {...select(engine,c,await solve(jobs),previous),refined:Boolean(previous)}
}
