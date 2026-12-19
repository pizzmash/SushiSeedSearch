import {icon, button, board, bites, strip, num, names, plates, noCut} from './ui.js'

export function preparation(row,load) {
  const seconds=Math.ceil(row.prep+row.retries*load)
  const minutes=Math.floor(seconds/60), rest=seconds%60
  return (minutes?minutes+'分':'')+(rest||!minutes?rest+'秒':'')
}

// Group consecutive retries in the overview. Live confirmation is still per game.
export function outline(steps) {
  if(!steps.length) return '調整なしで、今の試合を始める'
  const labels=[]
  let prev, count
  for(const {op,slot,pieces} of steps) {
    const type=op==='retry'?'再挑戦':'皿'+(slot+1)
    if(op==='refill') {
      labels.push(type+'に'+pieces.length+'貫提供','シャリを補充')
      prev=null
      continue
    }
    if(type!==prev) {
      prev=type
      count=1
    } else {
      labels.pop()
      count++
    }
    labels.push(op==='retry'?type+count+'回':type+'を'+(count>1?count+'回':'')+'完成')
  }
  return labels.join(' → ')
}

function stepLine(step,i,index) {
  const retry=step.op==='retry', refill=step.op==='refill'
  const label=retry?'再挑戦':`皿 ${step.slot+1}${refill?'　補充前':step.pieces.length<3?'　残り':''}`
  const preview=retry?strip(step.text):
    `<span class="line">${bites(step.pieces)}${icon('arrow',16)}
      ${refill?'シャリの到着':bites(step.text)}</span>`
  return `<li class="route-step ${i<index?'past':''}">
    <span class="step-index">${i<index?icon('check',16):i+1}</span><strong>${label}</strong>
    ${preview}${i===index?'<span class="badge">次の操作</span>':''}</li>`
}
export function routeFold(row,index=-1) {
  if(!row.steps.length) return ''
  return `<details class="fold" data-fold="routes"><summary>${icon('list')}調整の全手順（${row.steps.length}件）${icon('down',16)}</summary>
    <ol class="route-list">${row.steps.map((step,i)=>stepLine(step,i,index)).join('')}</ol></details>`
}

function cook(step) {
  const refill=step.op==='refill'
  return `<div class="handoff"><div><h3>皿 ${step.slot+1} に${step.pieces.length<3&&!refill?'残りの':''}${step.pieces.length}貫を提供</h3>
    ${bites(step.pieces,'large',true)}</div>
    ${icon('arrow',24)}
    <div><h3>${refill?'補充を待つ':'皿 '+(step.slot+1)+' の次の注文'}</h3>
    ${refill?'<div class="line rice">'+icon('rice',40)+' シャリ 14個</div>':bites(step.text,'large',true)}</div></div>`
}

export const openingCount = row => Math.min(...row.opening)

export function openingSummary(row) {
  const count=openingCount(row), ready=plates(row.orders).filter(noCut).length
  const initial=row.opening_initial[row.opening.indexOf(count)]
  const varies=row.opening.some((n,i)=>n!==count||row.opening_initial[i]!==initial)
  const meter=Array.from({length:14},(_,i)=>i>=count?'<i></i>':
    i<initial?'<i class="filled"></i>':'<i class="filled extra"></i>').join('')
  return `<div class="line opening">
    <div class="line"><b>仕込みなし</b><strong class="${count===14?'positive':''}">${count} / 14 貫</strong>
      <span class="rice-meter" aria-hidden="true">${meter}</span></div>
    <span class="sub">${varies?'最少時の例　':''}<span class="initial-count">初期注文 ${initial}貫</span> ＋ <span class="extra-count">追加注文 ${count-initial}貫</span></span>
    <span class="grow"></span><span>初期4皿のうち仕込み不要 <b>${ready}皿</b></span>
  </div>`
}

export function guideView(s) {
  const t=s.snapshot.target
  if(!t) return ''
  const i=t.index, step=t.steps[i], left=t.steps.length-i
  const retry=step?.op==='retry', refill=step?.op==='refill'
  const title=!step?'この4皿で本番です':retry?'ポーズから1回再挑戦':refill?`皿${step.slot+1}の途中でシャリを補充`:
    `皿${step.slot+1}を完成させる`
  const visible=!!t.paces?.length
  const hint=!step?(visible?'同じネタを続けて出し、あと1貫の皿を優先。シャリか出せるネタがなくなったらまとめ切り。':'追加の再挑戦は不要です。ポーズを解除する前に、本番の提供順を確認できます。'):
    retry?'ほかの皿を作らずに再挑戦して、新しく出た4皿と見比べてください。':
    refill?'新しいシャリが実際に届いたら記録します。補充が終わるまで次のネタは出しません。':
    'この皿だけに提供し、新しい注文が同じ位置に出るまで待ってください。'
  const guide=`<div class="intro"><div><div class="eyebrow">${step?'手順 '+(i+1)+' / '+t.steps.length:'調整完了'}　・　${t.paces?.length?'暗記なしの試算':'基準'} ${num(t.points)} 点</div>
    <h1>${title}</h1><p>${hint}</p></div>
    ${step?button('serving','手順を予習','book'):''}</div>`
  const show=retry||!step?`<div class="line"><h2>${step?'再挑戦後の注文':'本番の初期注文'}</h2>
    <span class="sub">第${step?step.game:t.game}試合</span>${left===1?'<span class="badge">本番</span>':''}</div>
    ${!step&&visible?openingSummary(t):''}
    ${board(step?step.text:t.orders,{showReady:!step&&visible})}`:cook(step)
  const controls=`<div class="line guide-actions"><div class="grow sub">
    ${!step?outline(t.steps):refill?'空になった時点では押しません。':
      retry?'4皿すべてが一致したら進みます。':'次の注文は '+names(step.text)+' です。'}</div>
    ${step?button('confirm-step',refill?'シャリが届いた':retry?'この4皿と一致':'次の注文と一致','check','primary wide',i):
      button('serving',t.paces?.length?'本番の一例を見る':'本番の手順を見る','book','primary wide')}</div>`
  const now=step?`<div class="line"><h2>今の注文</h2><span class="sub">第${s.snapshot.round}試合</span></div>
    ${board(s.snapshot.plates,{slot:step.slot,filled:s.snapshot.plates.map((_,n)=>
       !retry&&!refill&&n===step.slot?(1<<(3-step.pieces.length))-1:0)})}`:''
  return `${guide}${show}${controls}${now}${routeFold(t,i)}
    <div class="line footer"><p class="grow">${step?'注文が違うときは再挑戦後の初期4皿で位置を探し直せます。':'本番が終わったら、次の試合の初期4皿で位置を探し直せます。'}</p>
    ${button('new-relocate','現在位置を再計算','search','slim')}
    ${button('leave',step?'案内を止める':'案内を終了','close','plain slim')}</div>`
}

export function guideAction(app,act,val) {
  const t=app.s.snapshot.target, step=t.steps[t.index]
  if(act==='serving') return app.preview('serving')
  if(act==='leave') {
    if(!step) return app.observe('leave')
    return app.dialog('案内を止めますか？',
      '<p>最後に一致を確認した時点の注文に戻ります。実機で起きた追加注文やシャリの補充は、続けて記録できます。</p>',
      button('stop-guidance','案内を止める','','danger'))
  }
  if(act==='stop-guidance') {
    document.querySelector('dialog').close()
    return app.observe('leave')
  }
  if(act==='confirm-step'&&step&&Number(val)===t.index)
    return app.observe(step.op,{text:step.text,slot:step.slot??0})
}
