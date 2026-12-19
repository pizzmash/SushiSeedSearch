import {layers,prefer,routeDetails} from './frontier.js'
import {compareMetrics,foresight} from './foresight.js'
import {CLOCK} from './engine.js'

function round(n) {
  const x=n*100
  return ((x%1===0.5 && Math.floor(x)%2===0)?Math.floor(x):Math.round(x))/100
}
const quality=sc=>[sc.verified,sc.low,sc.total,sc.points]
const rank=(a,b)=>compareMetrics(quality(a.score),quality(b.score))||prefer(a.target,b.target)

function row({target:t,score:s}) {
  return {scene:t.state.scene,orders:t.state.plates.join(' '),game:t.state.rounds,
    retries:t.cost-t.paid,paid:t.paid,prep:round(t.frames/60),points:s.points,
    paces:s.paces,opening:s.opening,opening_initial:s.opening_initial,demand:s.demand,
    verified:s.verified,low:s.low,high:s.high,mean:s.verified?round(s.total/s.verified):null}
}

export function details(start,item,fresh) {
  const s=item.score
  return {...row(item),...routeDetails(start,item.target),refined:!!s.refined,
    plan_clock:s.plan_clock??CLOCK,score_counts:s.score_counts??[],
    origin:{game:start.rounds,orders:start.plates.join(' '),fresh}}
}

export class Search {
  constructor(engine,solve,cache,start,settings) {
    this.begin=performance.now()
    Object.assign(this,{engine,solve,cache,start,settings,depth:-1,full:0,quick:[]})
    this.results=new Map()
    this.frontier=layers(engine,start,settings)
    this.targets=[]
    if (!settings.visible) {
      const targets=new Map()
      for (const layer of this.frontier) for (const t of layer) {
        const key=t.state.scene
        if (!targets.has(key) || prefer(t,targets.get(key))<0) targets.set(key,t)
      }
      this.targets=[...targets.values()].sort(prefer)
      this.probe=this.targets.length>16
    }
  }
  get done() {
    return this.settings.visible?this.depth===this.settings.retries:this.results.size===this.targets.length
  }
  get screening() { return !!this.probe&&this.results.size===2 }
  key(c) { return [c.seed,c.scene,this.settings.visible].join('/') }
  save(target,score) {
    const item={target,score}
    this.results.set(target.state.scene,item)
    this.cache.set(this.key(target.state),score)
    if (!this.best || rank(item,this.best)<0) this.best=item
  }
  // A narrow beam changes only the queue. Only the complete twelve-variant
  // evaluation may publish a score or be used by a guide.
  async screen() {
    const from=this.quick.length+2
    const batch=this.targets.slice(from,from+16)
    const jobs=batch.filter(t=>!this.cache.has(this.key(t.state))).map(t=>[t.state,CLOCK,0,80])
    const played=await this.solve(jobs)
    let j=0
    for (const t of batch) {
      const score=this.cache.get(this.key(t.state))??played[j++]
      this.quick.push({t,points:score?.points??-1})
    }
    if (this.quick.length+2===this.targets.length) {
      this.quick.sort((a,b)=>b.points-a.points||prefer(a.t,b.t))
      const first=new Map()
      for (const {t} of this.quick) if (!first.has(t.paid)) first.set(t.paid,t)
      this.targets=this.targets.slice(0,2).concat([...new Set([...first.values(),...this.quick.map(x=>x.t)])])
      this.probe=false
    }
  }
  async tick() {
    if (this.done) return
    if (this.screening) return this.screen()
    if (!this.settings.visible) {
      const target=this.targets[this.results.size]
      const c=target.state
      this.save(target,this.cache.get(this.key(c))??await foresight(this.engine,this.solve,c))
      return
    }
    const until=performance.now()+125
    do {
      const layer=this.frontier.next().value
      this.depth++
      for (const t of layer) {
        const c=t.state, old=this.results.get(c.scene)
        if (old && prefer(old.target,t)<=0) continue
        const score=this.cache.get(this.key(c))??this.engine.visible(c)
        if (!old&&Math.min(...score.opening)===14) this.full++
        this.save(t,score)
      }
    } while (!this.done && (!this.results.size||performance.now()<until))
  }
  item(scene) {
    const item=this.results.get(scene)
    if (!item) throw Error('探索済みの局面を選択してください。')
    return item
  }
  async refine(scene) {
    if (this.settings.visible) throw Error('暗記なしの比較では提供順を固定しません。')
    const {target,score}=this.item(scene)
    if (score.refined) return
    const before=performance.now()
    this.save(target,await foresight(this.engine,this.solve,target.state,score))
    this.ms+=performance.now()-before
  }
  report(stop=false) {
    const {visible,retries,plates,avoid_refill,fresh}=this.settings
    const duration=this.ms??performance.now()-this.begin
    const done=this.results.size
    const info={visible,retries,done,count:visible?done:this.targets.length,seconds:round(duration/1000),
      depth:Math.max(this.depth,0),screening:this.screening,screened:this.quick.length,
      full_openings:this.full,complete:this.done,best:this.best?row(this.best):null}
    if (!this.done&&!stop) return {progress:info}
    this.ms=duration
    const ranked=[...this.results.values()].sort(rank)
    if (!ranked.length) throw Error('採点済みの局面がありません。')
    const rows=ranked.map(item=>visible&&done>64?row(item):details(this.start,item,fresh))
    const budgets=Array.from({length:plates+1},(_,limit)=>{
      const subset=rows.filter(r=>r.paid<=limit)
      return {limit,done:subset.length,count:visible?subset.length:this.targets.filter(t=>t.paid<=limit).length,
        scene:subset[0]?.scene??null}
    })
    return {search:{...info,plates,avoid_refill,rows,budgets,best:rows[0],
      initial:fresh?rows.find(r=>r.scene===this.start.scene)??null:null,
      idle:rows.find(r=>!r.paid)??null,short:rows.find(r=>r.paid+r.retries<=4)??null}}
  }
}
