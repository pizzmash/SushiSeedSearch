import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {first,clone,replay,tape,restart,relocate,parse} from '../dist/core/rng.js'
import {reactor} from '../dist/core/wasm.js'
import {scan} from '../dist/core/cpu.js'
import {loadEngine} from '../dist/core/engine.js'
import {Session} from '../dist/core/session.js'
import {layers,prefer,routeDetails} from '../dist/core/frontier.js'
import {Search} from '../dist/core/search.js'
import {compareCuts} from '../dist/fillets.js'
import {example} from '../dist/core/study.js'

const fixture=async name=>JSON.parse(await readFile('dist/'+name+'.json','utf8'))
const sample=await fixture('example')
const engine=await loadEngine(await readFile('dist/engine.wasm'),await fixture('model'))
const cpu=await reactor(await readFile('dist/scan.wasm'))
const start=()=>restart(first(sample.seed))
const seeds=[-2106130515,1976728501]
const initial={op:'start',text:'061301513525',seeds,device:'test'}
const retry={op:'retry',text:'116 152 655 346'}

test('signed seeds, shared first order, and the second opening',()=>{
  assert.deepEqual(seeds.map(s=>first(s).plates),seeds.map(()=>parse(initial.text)))
  assert.deepEqual(start(),{seed:sample.seed,scene:281,draws:308,rounds:2,
    plates:parse(retry.text),tips:[5,4]})
  assert.notDeepEqual(restart(first(seeds[0])).plates,start().plates)
  assert.throws(()=>parse('012'))
})

test('Wasm SIMD agrees with JS at both ends, every lane, and rejected tips',()=>{
  let rerolled=false
  for (let i=0;i<128;i++) {
    const u=i<64?i:2**32-128+i
    const order=first(u).plates.join('')
    if (first(u).scene>203) rerolled=true
    const from=u<64?0:2**32-64
    const hits=scan(cpu,order,from,64)
    assert.ok(hits.includes(u|0))
    assert.ok(hits.every(seed=>first(seed).plates.join('')===order))
    if (u>0) assert.deepEqual(scan(cpu,order,u-1,2).at(-1),u|0)
  }
  assert.ok(rerolled)
  for (const seed of seeds)
    assert.deepEqual(scan(cpu,initial.text,(seed>>>0)-10_001,20_003),[seed])
})

test('real serial routes consume rice before the fifth and tenth tickets',()=>{
  const c=start(), slots='1142434321'
  const {steps,state}=replay(c,[slots])
  assert.deepEqual(steps.filter(e=>e.op==='refill').map(e=>[e.delta,e.pieces.length]),[[14,2],[14,1]])
  const events=engine.trace(()=>engine.prepare(c,slots,steps.at(-2).draws-c.draws))
  assert.deepEqual(events.filter(e=>e.kind==='order').map(e=>e.replacement),
    steps.filter(e=>e.op==='ticket').map(e=>e.text))
  assert.deepEqual(events.filter(e=>e.kind==='rice').length,2)
  assert.equal(state.rounds,3)
  assert.deepEqual(c,start())
})

test('recovery keeps ambiguity across loading tips, never guesses a retry',()=>{
  const {state}=replay(start(),sample.path)
  const found=relocate([state],'220100400356')
  assert.deepEqual(found.map(c=>c.draws),[623,623])
  assert.equal(found.filter(c=>restart(clone(c)).plates.join('')==='213521263126').length,1)
  assert.equal(relocate([state],'001221511620')[0].draws,513)
  assert.throws(()=>relocate([state],'001221511620',0))
  assert.throws(()=>tape(state.seed).at(-1))
})

test('a 100 retry budget enumerates real routes, including the cut-free opening',()=>{
  for (const [seed,count,full] of [[1976728501,7863,11],[314159,7850,22]]) {
    const c=restart(first(seed))
    const all=new Map()
    for (const layer of layers(engine,c,{visible:true,plates:20,retries:100,fresh:true})) {
      for (const t of layer) {
        const key=t.state.scene
        if (!all.has(key)||prefer(t,all.get(key))<0) all.set(key,t)
      }
    }
    assert.equal(all.size,count)
    assert.equal([...all.values()].filter(t=>Math.min(...engine.visible(t.state).opening)===14).length,full)
    if (seed===314159) {
      const t=all.get(4480)
      assert.equal(t.state.plates.join(' '),'635 534 533 646')
      assert.equal(t.paid,6)
      assert.equal(routeDetails(c,t).path.length,53)
    }
  }
})

test('lightweight search ranks all three paces and retains exact setup paths',async()=>{
  const c=start()
  const s=new Search(engine,null,new Map(),c,{visible:true,fresh:true,retries:31,plates:12})
  while (!s.done) await s.tick()
  const rows=s.report().search.rows
  assert.equal(rows.length,2331)
  const full=rows.filter(r=>Math.min(...r.opening)===14)
  assert.equal(full.length,7)
  assert.equal(full.sort((a,b)=>compareCuts(a,b,'game'))[0].scene,1332)
  assert.equal(full.sort((a,b)=>compareCuts(a,b,'start'))[0].scene,1291)
  const target=s.item(1332).target
  assert.deepEqual(routeDetails(c,target).path,[...Array(11).fill(''),'11111',''])
  assert.deepEqual(s.item(1332).score.paces,[7200,6550,6170])
})

test('no-refill and mid-match constraints apply at every depth',()=>{
  const opts={visible:true,fresh:false,avoid_refill:true,plates:10,retries:5}
  const c=start()
  assert.throws(()=>[...layers(engine,c,{...opts,retries:0})])
  assert.throws(()=>[...layers(engine,c,{...opts,plates:31})])
  for (const layer of layers(engine,c,opts)) for (const t of layer) {
    const {path}=routeDetails(c,t)
    assert.equal(path[0],'')
    assert.ok(path.every(s=>s.length<=4))
    assert.equal(t.refills,0)
    assert.ok(t.paid<=10)
  }
})

test('8,580 point reference replays every stock event and grouped cut',()=>{
  const [g]=example(engine,sample).guides
  assert.deepEqual([g.points,g.verified,g.low,g.high,g.draws],[8580,160,8510,8680,392])
  assert.deepEqual([g.setup.length,g.setupEvents.length,g.study.length,g.events.length],[10,27,129,301])
  assert.equal(g.study[6].replacement,'665')
  assert.equal(g.study[6].slot,1)
  assert.ok(g.study.some(x=>x.during?.length&&x.count>1))
  for (const e of g.events) assert.ok(e.stock.every(n=>n>=0))
})

test('a wrong observation is atomic, reload and undo preserve the active guide',async()=>{
  const s=new Session(engine,sample)
  await s.action(initial)
  await s.action(retry)
  await s.action({op:'search',visible:true,retries:1,plates:2})
  while (!s.search.done) await s.action({op:'more'})
  const info=await s.action({op:'follow',scene:365})
  await assert.rejects(s.action({op:'ticket',slot:0,text:'000'}))
  assert.deepEqual(s.display(),info)
  await s.action({op:'ticket',slot:0,text:'212'})
  const restored=new Session(engine,sample)
  assert.ok(restored.restore(JSON.parse(JSON.stringify(s.log))))
  assert.equal(restored.display().target.index,1)
  assert.deepEqual((await restored.action({op:'serving'})).guides[0].study,
    (await s.action({op:'serving'})).guides[0].study)
  await restored.action({op:'undo'})
  assert.equal(restored.display().target.index,0)
  await restored.action({op:'reset'})
  assert.equal(restored.log.length,0)
  assert.equal(restored.display().count,0)
})
