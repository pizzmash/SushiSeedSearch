import {first,restart,replay} from './rng.js'
import {evaluate} from './foresight.js'
import {CLOCK} from './engine.js'
import {fishNames} from '../ui.js'

const full=[10,10,5,8,8,6,6,14,6,0,0,0]
const marker=(kind,step,fresh=true)=>({kind,at:0,stock:fresh?[...full]:null,step})

// Board cells are positional. Duplicate fish fill the first still-available
// cell. A completed ticket stays visible until that particular slot reopens.
class Board {
  constructor(c,setup=false,fresh=true) {
    this.steps=[]
    this.events=[marker('start',0,fresh)]
    this.served=this.completed=0
    this.pending=new Map()
    this.reset(c)
    this.add('start',setup?null:0,{hint:fresh?'左から皿1、2、3、4です。':
      '試合途中の注文です。提供済みのネタは未反映です。まず何も作らず再挑戦します。'})
  }
  reset(c) {
    if (this.pending.size) throw Error('追加注文の確認が必要です。')
    this.game=c.rounds
    this.plates=[...c.plates]
    this.filled=[0,0,0,0]
    this.sequence=['','','','']
  }
  snapshot() { return {board:[...this.plates],filled:[...this.filled]} }
  add(kind,at,fields={}) {
    const row={kind,at,slot:null,hint:'',served:this.served,completed:this.completed,
      game:this.game,...this.snapshot(),...fields}
    this.steps.push(row)
    return row
  }
  serve({fish,slot},at) {
    const ticket=this.plates[slot]
    const marked=[...ticket].findIndex((v,j)=>Number(v)===fish&&!(this.filled[slot]&(1<<j)))
    if (marked<0) throw Error('皿の注文と提供したネタが一致しません。')
    this.filled[slot]|=1<<marked
    this.sequence[slot]+=fish
    this.served++
    const complete=this.filled[slot]===7
    if (complete) this.completed++
    const row=this.add('serve',at,{slot,fish,marked,ticket,complete})
    if (complete) {
      row.sequence=this.sequence[slot]
      this.pending.set(slot,row)
    }
  }
  replace({slot,replacement},at,nested=false) {
    const prior=this.pending.get(slot)
    if (!prior) throw Error('未完成の皿に次の注文が入りました。')
    Object.assign(prior,{replacement,due:at})
    this.pending.delete(slot)
    const ticket=this.plates[slot]
    this.plates[slot]=replacement
    this.filled[slot]=0
    this.sequence[slot]=''
    if (!nested) this.add('order',at,{slot,replacement,ticket})
  }
}

function adjustment(engine,start,info) {
  if (!info.path.length) return {setup:[],setupEvents:[]}
  const b=new Board(start,true,info.origin.fresh)
  b.steps[0].check=0
  let c=start,checked=0
  for (const slots of info.path) {
    const {state,steps}=replay(c,[slots])
    const delta=steps.at(-1).draws-steps.at(-1).delta-c.draws
    const events=slots?engine.trace(()=>engine.prepare(c,slots,delta)):[]
    for (const ev of events) {
      if (ev.kind==='turn') continue
      if (ev.kind==='serve') b.serve(ev,null)
      if (ev.kind==='rice'||ev.kind==='order') {
        const check=info.steps[checked++]
        if (ev.kind==='rice' && check.op==='refill') b.add('rice',null)
        else if (ev.kind==='order' && check.op==='ticket' && ev.slot===check.slot &&
                 ev.replacement===check.text) b.replace(ev,null)
        else throw Error('調整中の注文とシャリの記録が一致しません。')
        b.steps.at(-1).check=checked
      }
      b.events.push({...ev,step:b.steps.length-1})
    }
    c=state
    const step=info.steps[checked++]
    if (step.op!=='retry'||c.plates.join(' ')!==step.text) throw Error('再挑戦の注文が一致しません。')
    b.reset(c)
    b.add('retry',null,{check:checked})
    b.events.push(marker('retry',b.steps.length-1))
  }
  if (checked!==info.steps.length||c.draws!==info.draws) throw Error('本番の乱数位置を確認できません。')
  return {setup:b.steps,setupEvents:b.events}
}

// Group a continuous visit to the cutting board without losing the exact
// order, stock and tick of passive changes between individual slices.
function cutBatch(b,log,i) {
  const {fish,at}=log[i]
  let last=i
  for (let j=i+1;j<log.length;j++) {
    const e=log[j]
    if (e.kind==='cut' && e.fish===fish) last=j
    else if (!['rice','refill','order'].includes(e.kind)) break
  }
  let count=0
  const during=[]
  for (let j=i;j<=last;j++) {
    const ev=log[j]
    if (ev.kind==='cut') count++
    else {
      if (ev.kind==='order') b.replace(ev,ev.at,true)
      const {kind,at,slot,replacement,resource}=ev
      during.push(kind==='order'?{kind,at,slot,replacement,after:count}:{kind,at,resource,after:count})
    }
    b.events.push({...ev,step:b.steps.length,part:count,...b.snapshot()})
  }
  const row=b.add('cut',at,{fish,count,action:fishNames[fish]+'を'+count+'枚切る',
    hint:'必要な枚数を切り、次の手順に進みます。'})
  if (count>1) row.until=log[last].at
  if (during.length) row.during=during
  return last
}

export function study(engine,c,score) {
  const b=new Board(c)
  let result
  const log=engine.trace(()=>{
    result=score.paces.length?engine.visible(c,true):engine.play(c,score.moves)
  })
  if (result.points!==score.points) throw Error('得点が再現できません。再探索してください。')
  for (let i=0;i<log.length;i++) {
    const ev=log[i],{kind,at,fish}=ev
    if (kind==='turn') continue
    if (kind==='cut') { i=cutBatch(b,log,i); continue }
    if (kind==='prep') b.add(kind,at,{fish,action:fishNames[fish]+'のそぎ切り',
      hint:'まな板で下ごしらえします。この操作だけでは切り身は増えません。'})
    if (kind==='serve') b.serve(ev,at)
    if (kind==='order') b.replace(ev,at)
    if (kind==='rice') b.add('rice',at)
    b.events.push({...ev,step:b.steps.length-1})
  }
  b.add('end',180,{hint:'最後の提供・完成も、時間内に加点された分だけが得点です。'})
  b.events.push({kind:'end',at:180,stock:b.events.at(-1).stock,step:b.steps.length-1})
  const {points,low,high,verified,paces,opening,opening_initial,demand}=score
  return {round:c.rounds,orders:c.plates.join(' '),draws:c.draws,deliveries:b.served,
    points,low,high,verified,paces,opening,opening_initial,demand,study:b.steps,events:b.events}
}

export function preview(engine,{start,state,score,info,index}) {
  return {planned:true,guides:[{...study(engine,state,score),
    ...adjustment(engine,start,info),confirmed:index}]}
}

export function example(engine,data) {
  const start=first(data.seed)
  for (let i=0;i<data.retry;i++) restart(start)
  const {state,steps}=replay(start,data.path)
  const score=evaluate(engine,state,{moves:data.actions,source:CLOCK,points:8580})
  if (!score) throw Error('見本の手順を確認できません。')
  const info={path:data.path,steps,draws:state.draws,origin:{fresh:true}}
  const result=preview(engine,{start,state,score,info,index:0})
  result.guides[0].example=true
  return result
}
