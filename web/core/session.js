import {first,restart,replacePlate,relocate,parse,clone,replay} from './rng.js'
import {parallelSolver,foresight,evaluate} from './foresight.js'
import {Search,details} from './search.js'
import {example,preview,study} from './study.js'
import {CLOCK} from './engine.js'

const observing=new Set(['start','retry','relocate','close','ticket','refill'])
const unique=xs=>[...new Set(xs)]
const mismatch='一致なし。入力順・空いた皿・シャリ到着の有無を確認してください。位置は変えていません。'

export class Session {
  constructor(engine,data) {
    this.engine=engine
    this.data=data
    this.solve=parallelSolver(engine)
    this.reset()
  }
  reset() {
    this.cache=new Map()
    this.device='自動選択（WebGPU / CPU）'
    this.options=[]
    this.fresh=false
    this.search=this.guide=null
    this.history=[]
    this.log=[]
  }
  display() {
    const cs=this.options
    const status={count:cs.length,device:this.device,undo:!!this.history.length,
      fresh:this.fresh,can_retry:false}
    if (!cs.length) return status
    const c=cs[0]
    status.known_seed=cs.every(x=>x.seed===c.seed)
    status.known_position=status.known_seed&&cs.every(x=>x.draws===c.draws)
    status.can_retry=!c.plates.includes('---')
    status.round=c.rounds
    status.plates=c.plates
    if (this.guide) status.target={...this.guide.info,index:this.guide.index}
    status.choices=cs.map(x=>({seed:x.seed,draws:x.draws,scene:x.scene,
      retry:status.can_retry?restart(clone(x)).plates.join(' '):''}))
    status.preview=c.plates.map((_,slot)=>{
      function predict(x,rice) {
        const next=clone(x)
        if (rice) next.draws+=14
        return replacePlate(next,slot)
      }
      return {plain:unique(cs.map(x=>predict(x,false))),rice:unique(cs.map(x=>predict(x,true)))}
    })
    return status
  }
  checkStep({op,text='',slot}) {
    const g=this.guide
    if (!g||op==='relocate') return null
    const expected=g.info.steps[g.index]
    if (!expected) return null
    if (expected.op==='ticket'&&op==='close'&&slot===expected.slot) return g
    if (op!==expected.op||(op==='ticket'&&slot!==expected.slot)||
        text.replace(/\s/g,'')!==expected.text.replace(/\s/g,''))
      throw Error('案内と一致しません。別の操作をした場合は案内を止め、実際の注文を照合してください。')
    return {...g,index:g.index+1}
  }
  observe(req) {
    const {op,text,slot,seeds,games}=req
    const guide=this.checkStep(req)
    const cs=this.options
    let next
    if (op==='start') {
      if (cs.length) throw Error('ゲームを起動し直した場合は「最初から」を選んでください。')
      const wanted=parse(text).join('')
      next=unique(seeds).map(first)
      if (next.some(x=>x.plates.join('')!==wanted)) throw Error('初期注文を検証できません。')
    } else if (!cs.length) throw Error('まず初戦の注文を照合してください。')
    else if (op==='relocate') {
      next=relocate(cs,text,games)
      if (!next.length) throw Error('一致なし。新しい試合の初期4皿と、進んだ試合数を確認してください。元の位置と案内は保持しています。')
    } else if (op==='retry') {
      if (cs[0].plates.includes('---')) throw Error('空き皿の次の注文を確認してください。')
      const wanted=parse(text).join(' ')
      const hits=new Map()
      for (const c of cs) {
        const x=restart(clone(c))
        if (x.plates.join(' ')===wanted) hits.set([x.seed,x.scene,...x.tips].join(),x)
      }
      next=[...hits.values()]
    } else {
      if (op!=='refill'&&(!Number.isInteger(slot)||slot<0||slot>3)) throw Error('皿番号を確認してください。')
      next=cs.map(clone).filter(c=>{
        if (op==='refill') c.draws+=14
        else if (op==='ticket') return replacePlate(c,slot)===text
        else if (op==='close') {
          if (c.plates[slot]==='---') throw Error('すでに空いている皿です。')
          c.plates[slot]='---'
        } else throw Error('不明な操作です。')
        return true
      })
    }
    if (!next.length) throw Error(mismatch)
    if (guide&&op!=='close'&&next[0].draws!==guide.info.steps[guide.index-1].draws)
      throw Error('乱数位置が案内と一致しません。')
    this.history.push({options:cs,fresh:this.fresh,guide:this.guide,device:this.device,offset:this.log.length})
    if (op==='start') this.device=req.device
    this.guide=guide
    this.options=next
    this.fresh=['start','retry','relocate'].includes(op)
    this.search=null
    this.log.push(req)
  }
  // Persist only observations and the selected tape. Rebuild all boards,
  // tips and guide checkpoints rather than trusting serialized HTML fields.
  restore(log) {
    try {
      for (const req of log) {
        if (observing.has(req.op)) this.observe(req)
        else if (req.op==='leave') { this.guide=null; this.log.push(req) }
        else if (req.op==='follow') {
          const start=this.options[0],{path,moves}=req
          if (!Array.isArray(path)||path.length>500||path.some(s=>typeof s!=='string')||
              !Array.isArray(moves)||moves.length>1200||moves.some(x=>!Number.isInteger(x)||x<0||x>33))
            throw Error()
          const {state,steps}=replay(start,path)
          const score=moves.length?evaluate(this.engine,state,{moves,source:CLOCK,
            points:this.engine.play(state,moves).points}):this.engine.visible(state)
          if (!score) throw Error()
          const info={steps,path,origin:{fresh:this.fresh},draws:state.draws,orders:state.plates.join(' '),
            game:state.rounds,points:score.points,paces:score.paces,opening:score.opening,
            opening_initial:score.opening_initial}
          this.guide={start,state,score,info,index:0}
          this.log.push(req)
        } else throw Error()
      }
    } catch {
      this.reset()
      return false
    }
    return true
  }
  async compare() {
    if (this.options.length!==1||!this.fresh) throw Error('初期4皿で候補を1つに絞ってください。')
    const c=clone(this.options[0]), guides=[]
    for (let i=0;i<3;i++) {
      const key=[c.seed,c.scene,false].join('/')
      const score=this.cache.get(key)??await foresight(this.engine,this.solve,c)
      this.cache.set(key,score)
      guides.push(study(this.engine,c,score))
      restart(c)
    }
    return {guides}
  }
  async action(req) {
    const {op,scene}=req
    if (op==='example') return example(this.engine,this.data)
    if (op==='plan') return this.compare()
    if (op==='serving') {
      if (!this.guide) throw Error('案内中の手順がありません。')
      return preview(this.engine,this.guide)
    }
    if (observing.has(op)) {
      this.observe(req)
      return {...this.display(),relocated:op==='relocate'}
    }
    if (op==='reset') this.reset()
    else if (op==='undo') {
      const old=this.history.pop()
      if (!old) throw Error('戻せる操作がありません。')
      this.log.length=old.offset
      this.options=old.options
      this.fresh=old.fresh
      this.guide=old.guide
      this.device=old.device
      this.search=null
    } else if (op==='leave') {
      this.guide=null
      this.log.push({op})
    } else if (op==='search') {
      if (this.options.length!==1) throw Error('照合を完了してください。')
      this.search=new Search(this.engine,this.solve,this.cache,this.options[0],{...req,fresh:this.fresh})
      return this.search.report()
    } else {
      const s=this.search
      if (!s) throw Error('照合位置が変わりました。再探索してください。')
      if (op==='more') { await s.tick(); return s.report() }
      if (op==='stop') return s.report(true)
      if (op==='refine') { await s.refine(scene); return s.report(true) }
      const item=s.item(scene), start=s.start, state=item.target.state, score=item.score
      const info=details(start,item,this.fresh)
      if (op==='details') return {details:info}
      const route={start,state,score,info,index:0}
      if (op==='preview_plan') return preview(this.engine,route)
      if (op!=='follow') throw Error('未知の探索操作です。')
      this.guide=route
      this.log.push({op,path:info.path,moves:score.moves??[]})
    }
    return this.display()
  }
}
