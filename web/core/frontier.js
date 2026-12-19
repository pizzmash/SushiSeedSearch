import {clone,restart,tape,replay,brief} from './rng.js'

// A single retry is encoded as an optional list of 1-based slots followed
// by "!". The separator sorts before any slot. Lexicographic ties therefore
// postpone the first paid action exactly like tuples of slot sequences.
export const pathOf=t=>t.path ? t.path.slice(0,-1).split('!') : []
export const prefer=(a,b)=>a.cost-b.cost || a.paid-b.paid || a.refills-b.refills ||
  a.blocks-b.blocks || a.switches-b.switches || (a.path<b.path?-1:a.path>b.path?1:0)

export function validate(start,{visible,retries,plates,fresh}) {
  const max=visible?500:30, cap=visible?30:10
  if (!Number.isInteger(retries)||retries<0||retries>max)
    throw Error('再挑戦回数は0〜'+max+'で指定してください。')
  if (!Number.isInteger(plates)||plates<0||plates>cap)
    throw Error('調整する皿数は合計0〜'+cap+'で指定してください。')
  if (!fresh&&!retries) throw Error('プレイ途中からは再挑戦を1回以上にしてください。')
  if (start.tips.length!==2||start.plates.includes('---')) throw Error('追加注文をすべて照合してください。')
}

// Explore only real serial-completion routes. Keep the two most recent
// loading tips until scoring: the older tip can change a future retry.
export function* layers(engine,start,settings) {
  validate(start,settings)
  const {fresh,retries,plates,avoid_refill}=settings
  const perGame=avoid_refill?4:10
  const root={state:clone(start),path:'',paid:0,refills:0,blocks:0,switches:0,
    frames:0,longest:0,cost:0}
  let layer=[root]
  yield fresh?layer:[]
  const rng=tape(start.seed)
  const visited=new Map(), edges=new Map()
  for (let depth=1;depth<=retries;depth++) {
    const pending=new Map()
    for (const t of layer) {
      const c=t.state
      const limit=depth===1&&!fresh?0:Math.min(perGame,plates-t.paid)
      let batch=edges.get(c.scene)
      if (!batch||batch.limit<limit) {
        // First occurrence of each draw count is the cheapest. Extra
        // completions with the same displacement cannot improve a suffix.
        const seen=new Set()
        const list=engine.placements(c,limit).filter(edge=>{
          if (seen.has(edge.delta)) return false
          seen.add(edge.delta)
          return true
        })
        batch={limit,list}
        edges.set(c.scene,batch)
      }
      for (const edge of batch.list) {
        const n=edge.slots.length
        if (n>limit) break
        const pos=c.draws+edge.delta
        let draw=pos+2
        while (c.tips.includes(rng.at(draw)%6)) draw++
        const scene=draw+49
        const key=scene*6+c.tips[0], paid=t.paid+n
        if (visited.get(key)<=paid) continue
        const old=pending.get(key)
        if (old && old.paid<paid) continue
        const candidate={paid,cost:depth+paid,refills:t.refills+Math.floor(n*3/14),
          blocks:t.blocks+(n>0),switches:t.switches+edge.switches,path:t.path+edge.slots+'!',
          t,edge,scene,pos}
        if (!old || prefer(candidate,old)<0) pending.set(key,candidate)
      }
    }
    layer=[]
    let earliest=Infinity
    const openings=new Map()
    for (const [key,node] of pending) {
      const {edge,scene,t,pos,...route}=node
      let state=openings.get(scene)
      if (!state) {
        state=restart({...t.state,draws:pos})
        if (state.scene!==scene) throw Error('再挑戦後の位置を検証できません。')
        openings.set(scene,state)
      } else {
        state={...state,tips:[state.tips[0],t.state.tips[0]]}
      }
      edge.frames??=engine.prepare(t.state,edge.slots,edge.delta)
      layer.push({...route,state,frames:t.frames+edge.frames,longest:Math.max(t.longest,edge.frames)})
      visited.set(key,node.paid)
      earliest=Math.min(earliest,scene)
    }
    for (const scene of edges.keys()) if (scene<earliest) edges.delete(scene)
    for (const key of visited.keys()) if (key<earliest*6) visited.delete(key)
    yield layer
  }
}

// Validate a selected target against individual observed tickets, including
// the rice refill before ticket 5 and ticket 10, without trusting edge deltas.
export function routeDetails(start,t) {
  const path=pathOf(t)
  const {state,steps}=replay(start,path)
  if (state.scene!==t.state.scene||state.draws!==t.state.draws||
      state.plates.join()!==t.state.plates.join()||state.tips.join()!==t.state.tips.join())
    throw Error('調整手順と予測した注文が一致しません。')
  return {path,steps,summary:brief(path),draws:state.draws,delta:state.draws-start.draws,
    refills:t.refills,longest:Math.round(t.longest*100/60)/100}
}
