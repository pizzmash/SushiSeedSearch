import {preferences,save,send,cancelScan} from './client.js'
import {esc, icon, fish, button, smallButton, disabled, note} from './ui.js'
import {editor, ordersView, ordersAction, importShot} from './orders.js'
import {plannerView, plannerAction, settingChanged} from './planner.js'
import {guideView, guideAction} from './guide.js'
import {newReview, reviewView, reviewAction, reviewKey, revealStep} from './review.js'

const $ = id => document.getElementById(id)
const s = {
  ready:false, scan:null, busy:'', error:'', sample:false,
  snapshot:{count:0}, editor:editor(), screen:'orders',
  settings:preferences({retries:11,plates:6,avoid:false,visible:false,scope:'none',riceFirst:true,mean:false,load:10,limit:90,goal:8200}),
  search:null, progress:null, pick:null, stop:false, list:'budget', page:0,
  review:null, example:null, studyView:'horizontal'
}

const screens = {
  orders:['注文の照合','照合','orders',ordersView],
  planner:['乱数調整','調整','tune',plannerView],
  guide:['実機での手順','案内','route',guideView],
  review:['手順の予習','予習','book',reviewView],
  sample:['予習の見本','見本','sample',reviewView],
}
function unavailable(key) {
  const a=s.snapshot
  if (key==='planner') {
    if (a.target) return '実機での案内を終了すると再び探せます'
    if (a.count!==1) return '注文を照合して候補を1件に絞ると使えます'
    if (!a.can_retry) return '空き皿の追加注文を照合してください'
    if (s.editor) return '注文の入力を完了するか、入力欄から戻ってください'
  }
  if (key==='guide'&&!a.target) return '乱数調整で案内を開始すると使えます'
  if (key==='review'&&!s.review&&!s.search&&!a.target) return '調整案を探すか、提供順を比較すると使えます'
  return ''
}

function nav(key) {
  const [label,short,symbol]=screens[key], why=unavailable(key)
  return `<button type="button" class="row" data-act="nav" data-val="${key}" title="${why||label}"
      aria-label="${label}" ${s.screen===key?'aria-current="page"':''} ${disabled(why)}>
    ${icon(symbol,21)}<span class="bar-long">${label}</span><span class="short-nav">${short}</span></button>`
}

function layout() {
  const a=s.snapshot
  const state=a.count===1?'特定済み':a.known_position?'位置特定済み':a.count?'候補 '+a.count+'件':'入力待ち'
  const [label,,symbol]=screens[s.screen]
  $('sidebar').innerHTML=`<div class="brand"><span class="logo">${fish(0)}</span>SushiSeedSearch</div>
    <nav class="nav-block" aria-label="スコアアタック"><h2>スコアアタック</h2>
      ${['orders','planner','guide','review'].map(nav).join('')}</nav>
    <nav class="nav-block nav-split" aria-label="練習"><h2>練習</h2>${nav('sample')}</nav>
    <div class="side-foot">${button('help','使い方','help','plain')}
      <button type="button" class="identity" data-act="info" title="照合の詳細">
        <span class="signal ${a.count===1?'':'waiting'}"></span>
        <span class="grow"><b>${state}</b><small>${a.round?'第'+a.round+'試合 ・ 詳細':'照合の詳細'}</small></span>
        ${icon('info',17)}</button></div>`
  const mode=s.screen==='sample'?'8,580点の見本':s.sample?'練習中':''
  $('bar').innerHTML=`<div class="title">${icon(symbol,22)}<h2>${label}</h2>
    ${mode?'<span class="badge">'+mode+'</span>':a.count?'<small>第'+a.round+'試合</small>':''}</div>
    ${a.undo&&!s.editor&&['orders','guide'].includes(s.screen)?
      button('undo','照合を戻す','undo','slim plain bar-long')+narrow('undo','直前の照合を戻す','undo'):''}
    ${a.count?button('reset','最初から','refresh','slim plain bar-long')+narrow('reset','最初から','refresh'):''}
    ${smallButton('info','照合の詳細','info').replace('square plain','square plain narrow-only')}
    ${smallButton('help','使い方','help').replace('square plain','square plain narrow-only')}`
}
function narrow(act,label,symbol) {
  return smallButton(act,label,symbol).replace('square plain','square plain short-nav')
}

let toastTimer
function toast(text) {
  clearTimeout(toastTimer)
  $('toast').textContent=text
  $('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,2800)
}
function dialog(title,html,footer='') {
  $('modal').innerHTML=`<div><div class="line"><h2 id="modal-title" class="grow">${esc(title)}</h2>
    ${smallButton('dismiss','閉じる','close')}</div>${html}
    <div class="line end">${button('dismiss',footer?'キャンセル':'閉じる','','plain')}${footer}</div></div>`
  $('modal').showModal()
}
function info() {
  const a=s.snapshot
  dialog('照合の詳細',`<dl><dt>候補</dt><dd>${a.count?a.count+'件':'未照合'}</dd>
    ${(a.known_position?a.choices.slice(0,1):a.choices)?.map((c,i)=>`<dt>${a.count>1&&!a.known_position?'候補 '+(i+1)+'　':''}シード</dt>
      <dd>${esc(c.seed)}</dd><dt>現在の乱数位置</dt><dd>${esc(c.draws)} 回消費済み</dd>`).join('')||''}
    ${a.known_position&&a.count>1?'<dt>未確定</dt><dd>ロード画面の履歴</dd>':''}
    <dt>アプリ</dt><dd>SushiSeedSearch</dd>
    <dt>計算環境</dt><dd>${esc(a.device)}</dd></dl>
    <p>シードはゲーム起動時の値です。試合中に注文が追加されたり、シャリが届いたりすると乱数位置が変わります。</p>`)
}
function help() {
  dialog('スコアアタックの使い方',`<ol>
    <li>初回ヘルプを終えた状態でゲームを起動し、寄り道せず1人用のスコアアタックを始めます。</li>
    <li>最初の4皿が出たら何も作らずポーズします。左の皿から、ゲームと同じ順に絵を選びます。間違えたらその1貫を押して選び直します。</li>
    <li>4皿の入力中は画像を貼り付けることもできます。4つの紫の注文枠が揃った画面を使います。画像はブラウザーの中でだけ読み取ります。</li>
    <li>複数の候補が出たときだけ再挑戦し、同じ4皿を探します。</li>
    <li>「乱数調整」で再挑戦と皿数の上限を決めます。「暗記なし」では、マグロ・サーモン・イカが少ない局面を試合全体または初期4皿で選べます。探索中もポーズを続けます。</li>
    <li>「手順を予習」で確認したら、案内を開始します。実機の注文が絵と同じときだけ「一致」を押してください。</li>
    <li>試合を終えたら、同じ起動のまま次の試合の初期4皿で「現在位置を再計算」できます。試合途中の4皿は使えません。</li>
    </ol><p>ゲームを再起動したら「最初から」でやり直します。入力と案内の履歴はこのブラウザに保存されます。「最初から」で履歴を削除できます。</p>
    <p>見本の注文では照合記録を使って練習できます。見本や予習を進めても、照合中の位置には影響しません。</p>`)
}

function paint({top=false,focus='',jump=''}={}) {
  const old=document.activeElement
  const id=old?.dataset.act, arg=old?.dataset.val, field=old?.dataset.field
  const main=$('main'), content=$('content')
  const pos=top?0:main.scrollTop
  const expanded=top?[]:[...content.querySelectorAll('details[open]')].map(d=>d.dataset.fold||d.querySelector('summary').textContent)
  if (s.ready) layout()
  const error=s.error?`<div role="alert">${note(s.error,'error')}</div>`:''
  const status=s.busy&&!s.progress?`<div class="status" role="status">${esc(s.busy)}</div>`:''
  content.innerHTML=s.scan?scanView():error+status+(s.ready?screens[s.screen][3](s):s.busy?'':button('boot','もう一度接続する','refresh','primary'))
  for (const el of content.querySelectorAll('details')) {
    if(expanded.includes(el.dataset.fold||el.querySelector('summary').textContent)) el.open=true
  }
  if(!s.busy&&s.error) $('toast').hidden=true
  $('sidebar').inert=$('bar').inert=!!s.busy
  content.inert=!!s.busy&&!s.progress&&!s.scan
  main.scrollTop=s.error?0:pos
  if(!s.busy) {
    let target=focus&&content.querySelector(focus)
    if(!target&&!top) target=field?document.querySelector(`[data-field="${field}"]`):
      id&&[...document.querySelectorAll('[data-act]')].find(b=>b.dataset.act===id&&b.dataset.val===arg&&!b.disabled&&b.getClientRects().length)
    if(target) target.focus({preventScroll:true})
    else if(top) main.focus({preventScroll:true})
    if(jump) content.querySelector(jump)?.scrollIntoView({block:'nearest'})
    if (['review','sample'].includes(s.screen)) revealStep(app)
  }
}

function scanView() {
  const {device,done,total}=s.scan
  const percent=(done*100/total).toFixed(1)
  return `<section><div class="intro"><div><h1>初戦の注文を照合中</h1>
    <p>ゲームはポーズしたまま、この画面を開いておいてください。</p></div></div>
    <div class="scan"><div class="line"><strong>${esc(device)}</strong><span class="grow"></span>
    <b>${percent}%</b></div>
    <progress aria-label="初戦の照合" value="${done}" max="${total}"></progress>
    <div class="line"><div class="grow sub">${device.startsWith('CPU')?'CPUで照合中です。端末によって数分かかることがあります。':'この端末内で約43億通りのシードを調べます。'}</div>
    ${button('cancel-scan','中止する','','secondary')}</div></div></section>`
}

async function request(op,fields={}) {
  const req={op,...fields}
  if (op==='start') {
    req.practice=s.sample
    s.scan={device:'計算環境を確認中',done:0,total:2**32}
    paint()
  }
  try {
    const {result,log}=await send(req,status=>{s.scan=status;paint()})
    if (log && !save(s.settings,s.sample,log)) toast('保存できないため、再読み込みすると履歴が消えます。')
    return result
  } finally { s.scan=null }
}

async function run(label,work,{top=true}={}) {
  if (s.busy) return
  s.busy=label
  s.error=''
  paint({top})
  try { await work() }
  catch(e) { s.error=e.message; top=false }
  finally {
    s.busy=''
    s.progress=null
    paint({top})
  }
}

function observe(op,data={}) {
  return run(op==='relocate'?'特定したシードで新しい初期4皿を探しています…':op==='start'?'初戦の注文と一致する局面を探しています…':'照合しています…',async()=>{
    const previous=s.snapshot
    const snap=await request(op,data)
    s.snapshot=snap
    if(!['follow','leave'].includes(op)) s.search=null
    s.review=null
    s.editor=snap.count?null:editor()
    if(op==='undo'&&!snap.count&&previous.plates) {
      s.editor.items=previous.plates.join('').split('')
      s.editor.cursor=-1
    } else if(!snap.count) s.sample=false
    if(op==='reset') {
      s.example=s.wideRange=null
      s.settings={...s.settings,retries:11,plates:6,avoid:false}
    }
    if(s.sample&&op==='retry'&&!snap.target&&snap.round===2) {
      s.wideRange=null
      s.settings={...s.settings,retries:1,plates:2}
    }
    s.screen=snap.target?'guide':'orders'
  })
}

function preview(op,fields={}) {
  const demo=op==='example'
  return run(demo?'見本を開いています…':op==='plan'?'3試合の提供順を比べています…':'予習の手順を準備しています…',async()=>{
    const data=await request(op,fields)
    const r=newReview(data,s.screen)
    if(demo) s.example=r
    else s.review=r
    s.screen=demo?'sample':'review'
  })
}

function navigate(key) {
  if(!screens[key]||unavailable(key)||key===s.screen) return
  if(key==='sample'&&!s.example) return preview('example')
  if(key==='sample') s.example.origin=s.screen
  if(key==='review'&&!s.review) {
    if(s.snapshot.target) return preview('serving')
    if(s.search) return preview('preview_plan',{scene:s.pick})
  }
  s.error=''
  s.screen=key
  paint({top:true})
}

const app={s,paint,observe,run,preview,request,toast,dialog,navigate}
function boot() {
  return run('準備しています…',async()=>{
    const data=await request('boot')
    if (!data.restored) {
      save(s.settings,false,[])
      toast('前回の履歴を読み込めません。新しい照合を開始してください。')
    }
    s.ready=true
    s.snapshot=data.state
    s.sample=!!s.snapshot.count&&data.state.device==='練習用の照合記録'
    s.editor=s.snapshot.count?null:editor()
    if(s.snapshot.target) {
      s.screen='guide'
      s.settings.visible=!!s.snapshot.target.paces?.length
    }
  })
}

function perform(act,val='') {
  if (act==='cancel-scan') return cancelScan()
  if (s.busy && act!=='stop') return
  $('toast').hidden=true
  switch (act) {
    case 'boot': return boot()
    case 'nav': return navigate(val)
    case 'dismiss': return $('modal').close()
    case 'info': return info()
    case 'help': return help()
    case 'reset':
      return dialog('初戦からやり直しますか？','<p>照合履歴と探索結果を消去します。ゲームを再起動したときに使ってください。</p>',button('confirm-reset','最初から始める','','danger'))
    case 'confirm-reset': $('modal').close(); return observe('reset')
    case 'new-relocate': {
      if(!s.snapshot.known_seed) return
      const entry=s.editor?.op==='retry'?s.editor:editor('relocate')
      Object.assign(entry,{op:'relocate',games:1,origin:s.screen})
      s.editor=entry
      s.screen='orders'
      s.error=''
      return paint({top:true})
    }
    case 'undo': return observe('undo')
  }
  if (s.screen==='orders') return ordersAction(app,act,val)
  if (s.screen==='planner') return plannerAction(app,act,val)
  if (s.screen==='guide') return guideAction(app,act,val)
  return reviewAction(app,act,val)
}

document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]')
  if(b?.dataset.act==='confirm-step'&&e.detail>1) return
  if(b&&!b.disabled) perform(b.dataset.act,b.dataset.val)
})
document.addEventListener('paste',e=>{
  if(!$('modal').open) importShot(app,e.clipboardData?.files[0])
})
document.addEventListener('dragover',e=>{
  if(e.dataTransfer.types.includes('Files')) e.preventDefault()
})
document.addEventListener('drop',e=>{
  if(!e.dataTransfer.types.includes('Files')) return
  e.preventDefault()
  if(!$('modal').open) importShot(app,e.dataTransfer.files[0])
})
document.addEventListener('input',e=>{
  if(e.target.id==='games'&&s.editor?.op==='relocate')
    s.editor.games=Number.isFinite(e.target.valueAsNumber)?e.target.valueAsNumber:null
  if(!s.busy&&e.target.dataset.field) settingChanged(app,e.target,false)
})
document.addEventListener('change',e=>{
  if(e.target.id==='shot') return importShot(app,e.target.files[0])
  if(!s.busy&&e.target.dataset.field) settingChanged(app,e.target,true)
})
window.addEventListener('resize',()=>{
  if(['review','sample'].includes(s.screen)) revealStep(app)
})
document.addEventListener('keydown',e=>{
  if ($('modal').open||s.busy||!s.ready||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,select,textarea')) return
  if(['review','sample'].includes(s.screen)&&reviewKey(app,e.key)) e.preventDefault()
  if(s.screen==='orders'&&s.editor) {
    if(e.key==='Backspace') {e.preventDefault(); perform('erase')}
    else if(e.key==='Enter'&&!e.target.closest('button,summary')) {e.preventDefault();perform('submit')}
  }
})
window.addEventListener('pagehide',()=>{if(s.ready) save(s.settings,s.sample)})
boot()
