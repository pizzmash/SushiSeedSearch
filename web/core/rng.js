// One-based absolute draws keep retries and the kitchen on the same clock.
// The last four draws at an offset are also the four words needed by Wasm.
class Tape {
  constructor(seed) {
    this.words = new Uint32Array(1024)
    let v = seed
    for (let i=0; i<4; i++) {
      this.words[i] = v
      v = Math.imul(v,1812433253)+1
    }
    this.length = 4
  }
  at(draw) {
    if (!Number.isSafeInteger(draw) || draw < 0 || draw > 10_000_000) throw Error('乱数位置を確認してください。')
    const i = draw+3
    if (i >= this.words.length) {
      const next = new Uint32Array(Math.max(i+1024,this.words.length*2))
      next.set(this.words)
      this.words = next
    }
    const a = this.words
    for (let j=this.length; j<=i; j++) {
      const t = a[j-4] ^ (a[j-4]<<11)
      a[j] = a[j-1] ^ (a[j-1]>>>19) ^ t ^ (t>>>8)
    }
    if (i>=this.length) this.length = i+1
    return a[i]
  }
  state(draw) {
    this.at(draw)
    return this.words.subarray(draw,draw+4)
  }
}

const tapes = new Map()
export function tape(seed) {
  if (!tapes.has(seed)) {
    if (tapes.size>=16) tapes.delete(tapes.keys().next().value)
    tapes.set(seed,new Tape(seed))
  }
  return tapes.get(seed)
}

export function fishAt(word) {
  const r = word % 135
  return (r<21)+(r<41)+(r<51)+(r<61)+(r<86)+(r<111)
}
export function parse(text) {
  const code = text.replace(/\s/g,'')
  if (!/^[0-6]{12}$/.test(code)) throw Error('4皿の注文を左から順に入力してください。')
  return code.match(/.../g)
}
export const clone = c => ({...c,plates:[...c.plates]})

export function replacePlate(c, slot) {
  const rng = tape(c.seed)
  c.plates[slot] = '---'
  const showing = c.plates.join('')
  let order = ''
  while (order.length<3) {
    const f = String(fishAt(rng.at(++c.draws)))
    if (order.split(f).length<=2 && (showing+order).split(f).length<=5) order+=f
  }
  c.plates[slot] = order
  return order
}

function load(c) {
  const rng = tape(c.seed)
  ++c.draws // Background
  let tip
  do { tip=rng.at(++c.draws)%6 } while (c.tips.includes(tip))
  c.tips=[tip,...c.tips.slice(0,1)]
  c.draws+=49 // Costumes
}

export function restart(c) {
  load(c)
  c.rounds++
  c.scene=c.draws
  c.draws+=15 // 14 rice orientations and one AI draw
  c.plates=[]
  for (let i=0;i<4;i++) replacePlate(c,i)
  return c
}

export function first(seed) {
  const c={seed:seed|0,draws:101,rounds:0,tips:[],plates:[]}
  load(c)
  return restart(c)
}

// Intervening manual play may have consumed a different number of draws.
// Search from the earliest possible next match, retaining ambiguous tip histories.
export function relocate(options,text,games=1) {
  if (!options.length || new Set(options.map(c=>c.seed)).size!==1)
    throw Error('シードを1つに絞ってから位置を再計算してください。')
  if (!Number.isInteger(games) || games<1 || games>100) throw Error('進んだ試合数は1〜100で指定してください。')
  const expected=parse(text), base=options.reduce((a,b)=>a.scene<=b.scene?a:b)
  let tips=options.map(c=>c.tips)
  for (let i=0;i<games;i++) {
    const next=new Map()
    for (const pair of tips) for (let t=0;t<6;t++) {
      if (!pair.includes(t)) next.set(6*t+pair[0],[t,pair[0]])
    }
    tips=[...next.values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  }
  const found=new Map(), rng=tape(base.seed), from=base.scene+games*78
  for (let scene=from;scene<from+65536;scene++) {
    if (fishAt(rng.at(scene+16))!==Number(expected[0][0])) continue
    const c={seed:base.seed,scene,rounds:base.rounds+games,draws:scene+15,plates:[]}
    if (!expected.every((order,slot)=>replacePlate(c,slot)===order)) continue
    const tip=rng.at(scene-49)%6
    for (const pair of tips) if (tip===pair[0]) found.set([c.draws,...pair].join(),{...c,tips:pair})
  }
  return [...found.values()]
}

export function replay(start,path) {
  const c=clone(start), steps=[]
  for (const slots of path) {
    if (!/^[1-4]{0,10}$/.test(slots)) throw Error('調整手順の皿番号を確認してください。')
    for (let j=0;j<slots.length;j++) {
      const slot=Number(slots[j])-1, cook=c.plates[slot], game=c.rounds
      const left=14-j*3%14, split=left<3?left:0
      if (split) {
        c.draws+=14
        steps.push({op:'refill',slot,cook,pieces:cook.slice(0,split),text:'',draws:c.draws,delta:14,game})
      }
      const before=c.draws, text=replacePlate(c,slot)
      steps.push({op:'ticket',slot,cook,pieces:cook.slice(split),text,draws:c.draws,delta:c.draws-before,game})
    }
    const before=c.draws
    restart(c)
    steps.push({op:'retry',text:c.plates.join(' '),draws:c.draws,delta:c.draws-before,game:c.rounds})
  }
  return {state:c,steps}
}

export function brief(path) {
  return path.map(x=>x+'R').join('').match(/(.)\1*/g)?.map(group=>
    (group[0]==='R'?'再挑戦':'皿'+group[0]+'を完成')+(group.length>1?'×'+group.length:'')
  ).join(' → ') || 'このまま本番'
}
