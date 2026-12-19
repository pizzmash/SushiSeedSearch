import {tape} from './rng.js'
import {reactor,asset} from './wasm.js'

export const CLOCK=6000
const DELAYS=[9,18,27]
const RECORD_WORDS=17
const EVENTS=['turn','prep','cut','take','make','wrap','serve','order','refill']

// Translate the native 60 Hz event log into inventory changes. "turn" marks
// a new decision, even if two consecutive operations cut the same fish.
function decode(words) {
  const rows=[]
  for (let i=0;i<words.length;i+=RECORD_WORDS) {
    const [frame,type,fish,slot,detail]=words.subarray(i,i+5)
    const row={at:frame/60,kind:EVENTS[type],stock:Array.from(words.subarray(i+5,i+17))}
    if (slot>=0) row.slot=slot
    if (row.kind==='order') row.replacement=String(detail).padStart(3,'0')
    if (row.kind==='refill') {
      if (fish===7) row.kind='rice'
      row.resource=fish
      if (detail>frame) row.ready=detail/60
    } else if (fish>=0) row.fish=fish
    rows.push(row)
  }
  return rows
}

export async function loadEngine(source,model) {
  const wasm=await reactor(source??await asset('../engine.wasm'))
  return new Engine(wasm,model??await asset('../model.json','json'))
}

// Layout of the shared scratch array (units of int32): first 32 cells for
// inputs, moves at 32, stats at 1240, sample clocks at 1250 and output at 1500.
// Read fresh views after calls which can grow WebAssembly.Memory.
class Engine {
  constructor(wasm,model) {
    this.w=wasm
    this.variants=model.variants
    this.base=wasm.scratch()
  }
  ptr(offset) { return this.base+offset*4 }
  get cells() {
    if (!this.view?.length) this.view=new Int32Array(this.w.memory.buffer,this.base,65536)
    return this.view
  }
  position(c,draw=c.scene+15) {
    this.cells.set(tape(c.seed).state(draw))
  }
  trace(run) {
    this.w.begin_trace()
    let n
    try { run() } finally { n=this.w.end_trace() }
    return decode(new Int32Array(this.w.memory.buffer,this.w.trace_data(),n*RECORD_WORDS))
  }
  placements(c,limit) {
    const rows=[{delta:0,slots:'',switches:0}]
    if (!limit) return rows
    this.position(c,c.draws)
    this.cells.set(c.plates.join('').split(''),4)
    const n=this.w.completions(this.base,this.ptr(4),limit,this.ptr(16),21840)
    if (n<0) throw Error('調整皿の探索に失敗しました。')
    const data=this.cells
    for (let i=16;i<16+3*n;i+=3) {
      const delta=data[i+1]
      let slots='',code=data[i+2],switches=0
      for (let j=0;j<data[i];j++) {
        if (j && (code&3)+1!==Number(slots[0])) ++switches
        slots=String(1+(code&3))+slots
        code>>>=2
      }
      rows.push({delta,slots,switches})
    }
    return rows
  }
  prepare(c,slots,delta) {
    if (!slots) return 0
    if (!/^[1-4]{1,10}$/.test(slots)) throw Error('調整皿の指定が不正です。')
    this.position(c)
    const bytes=new Uint8Array(this.w.memory.buffer,this.ptr(4),11)
    for (let i=0;i<slots.length;i++) bytes[i]=slots.charCodeAt(i)
    bytes[slots.length]=0
    const frames=this.w.preparation(this.base,this.ptr(4),delta)
    if (frames<0) throw Error('調整手順と乱数位置が一致しません。')
    return frames
  }
  visible(c,onlyMiddle=false) {
    this.position(c)
    const values=onlyMiddle?[18]:DELAYS
    const runs=values.map(delay=>{
      this.w.visible(this.base,delay,this.ptr(4))
      return Array.from(this.cells.subarray(4,11))
    })
    const paces=runs.map(r=>r[0])
    return {points:paces[onlyMiddle?0:1],verified:paces.length,total:paces.reduce((a,b)=>a+b,0),
      low:Math.min(...paces),high:Math.max(...paces),paces,opening:runs.map(r=>r[1]),
      opening_initial:runs.map(r=>r[2]),demand:runs.map(r=>r.slice(3))}
  }
  solve(c,clock,index,width=0) {
    const variant=this.variants[index]
    this.cells.set(variant.weights)
    const n=this.w.solve_at(c.seed,clock,c.scene,width||variant.width,this.ptr(32),1200,
      this.ptr(1240),this.base)
    if (n<=0) return null
    return {points:this.cells[1240],frame:this.cells[1241],source:clock,
      moves:Array.from(this.cells.subarray(32,32+n))}
  }
  sample(c,moves,clocks) {
    if (moves.length>1200||clocks.length>250) throw Error('手順の長さが上限を超えました。')
    this.cells.set(moves,32)
    this.cells.set(clocks,1250)
    const count=this.w.sample_clocks(c.seed,c.scene,this.ptr(32),moves.length,
      this.ptr(1250),clocks.length,this.ptr(1500))
    if (count!==clocks.length) throw Error('時計の検算に失敗しました。')
    return Array.from(this.cells.subarray(1500,1500+count))
  }
  play(c,moves,clock=CLOCK) {
    if (!moves.length || moves.length>1200) throw Error('提供手順の長さが不正です。')
    this.position(c)
    this.cells.set(moves,32)
    const points=this.w.playback(this.base,this.ptr(32),moves.length,clock,this.ptr(4))
    return {points,frame:this.cells[4]}
  }
}
