import {readOrders} from './scan.js'
import {fishNames, fish, icon, plateNames, board, bites, strip, button, smallButton, disabled, note} from './ui.js'

export function editor(op='start',slot=0) {
  return {op,slot,items:Array(op==='ticket'?3:12).fill(null),cursor:0,history:[]}
}

function remember(e) {
  e.history.push({items:[...e.items],cursor:e.cursor})
  if (e.history.length>100) e.history.shift()
}
export function choose(e,code) {
  if (!e || e.cursor<0 || !/^[0-6]$/.test(code)) return
  remember(e)
  e.items[e.cursor]=code
  const next=e.items.findIndex((v,i)=>i>e.cursor && v===null)
  e.cursor=next>=0?next:e.items.indexOf(null)
}

function tray(e) {
  let groups=''
  for (let i=0;i<e.items.length;i+=3) {
    const pos = e.op==='ticket'?e.slot+1:i/3+1
    const cells=e.items.slice(i,i+3).map((v,j)=>{
      const on=e.cursor===i+j
      const text=v===null?'未入力':fishNames[v]
      return `<button type="button" class="piece cell ${on?'writing':''} ${v===null?'empty':''}"
        data-act="cell" data-val="${i+j}" aria-label="皿${pos}の${j+1}貫目　${text}を変更" ${on?'aria-current="step"':''}>
        <span class="food">${v===null?icon('plus',22):fish(v)}</span>
        <small>${v===null?(on?'ここ':''):text}</small></button>`
    }).join('')
    const count=e.items.slice(i,i+3).filter(v=>v!==null).length
    groups+=`<section class="dish"><div class="dish-label">皿 ${pos}
      ${count===3?icon('check',16):''}</div><div class="servings">${cells}</div></section>`
  }
  return `<div class="board entry-board ${e.op==='ticket'?'one':''}">${groups}</div>`
}

function entry(s) {
  const e=s.editor, count=e.items.filter(x=>x!==null).length
  const open=e.op==='start', one=e.op==='ticket'
  const recovering=e.op==='relocate'
  const title=recovering?'現在位置を再計算':open?'最初の4皿を入力':one?`皿${e.slot+1}の新しい注文`:'再挑戦後の4皿を入力'
  const confirm=recovering?'この4皿で再計算':open?'初戦を照合':one?'追加注文を照合':'再挑戦を照合'
  const intro=recovering?'同じ起動のまま次の試合を始め、何も作らずポーズします。新しい初期4皿を左から入力してください。':open?'ポーズして、左から順にネタを選んでください。':
    one?'新しい注文が出てから、左から順に3貫選んでください。':'同じモードで再挑戦して、新しく出た注文を左から順に選んでください。'
  const ready=count===e.items.length
  const predicted=one?s.snapshot.preview[e.slot].plain:[]
  return `<section class="entry">
    <div class="intro"><div><h1>${title}</h1><p>${intro}</p></div>
      ${!one?`<div class="line screenshot">
        <input id="shot" type="file" accept="image/png,image/jpeg,image/webp,image/bmp" hidden>
        ${button('screenshot','スクショから入力','image','secondary')}
        <span class="sub">Ctrl + V で貼り付け</span></div>`:''}
      ${open?'':button('cancel-entry','戻る','back','plain')}</div>
    ${recovering?`<div class="line recovery-games">
      <label class="line">前回の照合から
        <input id="games" type="number" inputmode="numeric" min="1" max="100" required step="1"
          aria-label="前回の照合から進んだ試合数" value="${e.games??''}">試合進んだ</label>
      <span class="sub">次の試合なら1のまま。皿数・補充回数の入力は不要です。</span>
    </div>`:''}
    <div class="line board-tools"><strong>${one?'追加の注文':'ゲーム画面の注文'}</strong>
      <span class="sub">${count} / ${e.items.length} 貫</span><span class="grow"></span>
      ${button('erase','1つ戻す','delete','plain slim','',disabled(!e.history.length))}
      ${button('clear-entry','クリア','trash','plain slim','',disabled(!count))}</div>
    ${one&&!count&&predicted.length?`<div class="line quick-ticket">
      <strong>予測した注文</strong>
      ${predicted.map(order=>`<button class="btn" type="button" data-act="predicted" data-val="${order}">
        ${bites(order)}これを入力</button>`).join('')}</div>`:''}
    ${tray(e)}
    <section class="palette">
      <div class="line"><h2>ネタを選ぶ</h2>
        <span class="sub">${e.cursor===-1?'直すときは上のネタを選択':`皿 ${one?e.slot+1:Math.floor(e.cursor/3)+1} の ${e.cursor%3+1} 貫目`}</span></div>
      <div class="ingredients">${fishNames.map((name,k)=>
        `<button type="button" class="ingredient" data-act="fish" data-val="${k}" ${disabled(e.cursor<0)}>
          ${fish(k)}<span>${name}</span></button>`).join('')}</div>
    </section>
    <div class="line action-row">
      <div class="sub grow">${ready?'注文が合っているか確認してください。':'入力済みのネタを押すと、その1貫だけ直せます。'}</div>
      ${button('submit',confirm,'search','primary wide','',disabled(!ready))}
    </div>
    ${recovering?note('シードはそのまま使います。一致したら前の案内を終了します。ゲームを起動し直した場合は「最初から」を選んでください。'):''}
    ${e.op==='retry'&&s.snapshot.known_seed?recoveryEntry('予測と違う場合は、入力した4皿で位置を探し直せます。'):''}
    ${open?`<div class="practice">${icon('sample',22)}<div><strong>ゲームを起動せずに試す</strong>
      <p>見本の4皿を使って、照合から乱数調整まで試せます。</p></div>
      ${button('sample-order','見本の注文を入れる','','secondary','',disabled(count>0))}</div>`:''}
    </section>`
}

function candidates(s) {
  const a=s.snapshot
  const alternatives=[...new Set(a.choices.map(c=>c.retry).filter(Boolean))]
  if (!alternatives.length) return note('空いている皿の新しい注文を先に照合してください。','warn')
  const explain=a.known_position?'同じ位置でも、過去のロード画面によって次の注文が変わることがあります。':
    a.known_seed?'シードは同じですが、乱数位置が複数残っています。':'候補が'+a.count+'件あります。'
  return `<div class="intro"><div><h1>${a.known_position?'現在位置は特定済みです':'もう一度、注文を確認'}</h1>
    <p>${explain}何も作らずポーズから再挑戦し、新しい4皿と同じ行を選んでください。</p>
    </div></div>
    ${s.sample&&!a.known_seed?note('見本では、サーモン・サーモン・イワシで始まる行を選びます。'):''}
    <div class="line"><h2>再挑戦後の候補</h2><span class="grow"></span>
      ${button('new-retry','自分で入力','edit','slim')}</div>
    <div class="candidate-list">${alternatives.map((v,i)=>
      `<button type="button" class="row candidate" data-act="match-retry" data-val="${v}"
        aria-label="候補${i+1}　${plateNames(v)} と一致">
        <strong>${String.fromCharCode(65+i)}</strong>${strip(v)}
        <span class="pick">これと一致 ${icon('right',16)}</span></button>`).join('')}</div>
    <p class="sub">合う行がないときは、前の入力や再挑戦の回数を確認してください。</p>`
}

function tracking(a) {
  return `<section class="tracking"><div class="line"><h2>追加注文を追う</h2>
    <span class="grow"></span>${button('rice','シャリが届いた','rice','slim')}</div>
    <p class="sub">新しい注文が出たときに照合します。シャリは補充された瞬間に記録します。</p>
    <div class="predictions">${a.preview.map(({plain,rice},i)=>{
      const blank=a.plates[i]==='---'
      return `<div class="prediction"><strong>皿 ${i+1}</strong>
        <div class="pred"><small>次の注文</small>${plain.map(k=>bites(k)).join('')}</div>
        <div class="pred"><small>先にシャリが届く場合</small>${rice.map(k=>bites(k)).join('')}</div>
        <div class="line">${button('empty-slot',blank?'空き':'空きにする','','slim plain',i,disabled(blank))}
        ${button('new-ticket','追加を照合','','slim',i)}</div></div>`
    }).join('')}</div></section>`
}

function recoveryEntry(text) {
  return `<div class="line recovery-link"><p class="grow">${text}</p>
    ${button('new-relocate','現在位置を再計算','search','secondary')}</div>`
}

export function ordersView(s) {
  if (s.editor) return entry(s)
  const a=s.snapshot
  const unique=a.count===1
  let html=unique?`<div class="intro"><div><h1>${a.target?'照合中の注文':'局面を特定しました'}</h1>
    <p>${a.target?'案内に沿って注文を確認してください。':a.fresh?'この4皿を起点に、得点を狙える本番の局面を探せます。':'試合の途中からは、一度再挑戦してから調整します。'}</p></div>
    ${a.target?button('nav','案内に戻る','route','primary','guide'):
      button('nav','乱数調整へ','arrow','primary','planner',disabled(!a.can_retry))}</div>`:candidates(s)
  html+=`<div class="line"><h2>${unique?'現在の注文':'前に照合した4皿'}</h2><span class="sub">第${a.round}試合</span>
    <span class="grow"></span>${!a.target&&unique?button('new-retry','再挑戦を照合','refresh','slim','',disabled(!a.can_retry)):''}</div>
    ${board(a.plates)}`
  if (a.known_position&&(a.relocated||!unique)) html=note(`第${a.round}試合の現在位置は、乱数を${a.choices[0].draws.toLocaleString('ja-JP')}回消費したところです。`,'good')+html
  if (a.known_seed) html+=recoveryEntry('試合後や注文がずれたときは、次の試合の初期4皿で再照合できます。')
  if (a.target) return html
  if (unique && a.fresh) html+=`<div class="line action-row">
    <p class="grow sub">今の注文と、何も作らず再挑戦した場合の提供手順も比較できます。</p>
    ${button('compare-plans','提供順を比較','book','slim')}</div>`
  if (unique&&a.can_retry) html+=`<details class="fold"><summary>${icon('redo')}次に再挑戦したときの4皿${icon('down',16)}</summary>
    ${board(a.choices[0].retry)}</details>`
  html+=`<details class="fold" ${(!a.fresh||!a.can_retry)?'open':''}><summary>${icon('list')}試合を続ける場合の注文・シャリの記録${icon('down',16)}</summary>
    ${tracking(a)}</details>`
  return html
}

export function ordersAction(app,act,val) {
  const {s}=app, e=s.editor
  switch(act) {
    case 'predicted':
      remember(e)
      e.items=val.split('')
      e.cursor=-1
      break
    case 'screenshot': return document.getElementById('shot').click()
    case 'cell': e.cursor=+val; break
    case 'fish': choose(e,val); break
    case 'clear-entry':
      remember(e); e.items.fill(null); e.cursor=0; break
    case 'erase':
      if (e.history.length) Object.assign(e,e.history.pop())
      break
    case 'sample-order':
      s.sample=true
      s.editor=editor()
      for (const k of '061301513525') choose(s.editor,k)
      break
    case 'cancel-entry':
      s.editor=null
      if(e.origin==='guide'&&s.snapshot.target) s.screen='guide'
      break
    case 'new-retry': s.editor=editor('retry'); break
    case 'new-ticket': s.editor=editor('ticket',+val); break
    case 'submit':
      if (e.items.includes(null)) return
      if(e.op==='relocate') {
        if(!document.getElementById('games').reportValidity()) return
        return app.observe('relocate',{text:e.items.join(''),games:e.games})
      }
      return app.observe(e.op,{text:e.items.join(''),slot:e.slot})
    case 'match-retry': return app.observe('retry',{text:val})
    case 'empty-slot': return app.observe('close',{slot:+val})
    case 'rice': return app.observe('refill')
    case 'compare-plans': return app.preview('plan')
    default: return false
  }
  if (s.editor?.op==='start') s.sample=s.editor.items.join('')==='061301513525' && (s.sample||act==='sample-order')
  s.error=''
  app.paint({focus:act==='fish'&&e.cursor<0?'[data-act="submit"]':'',top:['new-ticket','new-retry','cancel-entry'].includes(act)})
}

export function importShot(app,file) {
  const {s}=app,e=s.editor
  if(!file||s.busy||s.screen!=='orders'||!e||e.op==='ticket') return
  return app.run('スクショから4皿を読み取っています…',async()=>{
    const items=await readOrders(file)
    remember(e)
    e.items=items
    e.cursor=-1
    if(e.op==='start') s.sample=false
    app.toast('4皿を読み取りました。絵が合っているか確認してください。')
  })
}
