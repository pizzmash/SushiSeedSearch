import {stockView, roundLabel, bindStock, stockAction} from './changes.js'
import {timeline, bindTimeline, showCue, pan, panControls} from './timeline.js'
import {active, icon, button, disabled, board, fishNames, plateNames, names, fish, bites, cutNotes, esc, num} from './ui.js'

export function newReview(data,origin) {
  const g=data.guides[0]
  const i=g.setup?.findIndex(row=>row.check===(g.confirmed||0))??-1
  return {guides:data.guides,origin,game:0,setup:i>=0&&i<g.setup.length-1,
    index:{setup:Math.max(0,i),study:0},compact:false}
}
function current(s) {
  const r=s.screen==='sample'?s.example:s.review
  const g=r.guides[r.game], key=r.setup?'setup':'study'
  return {r,g,key,steps:g[key],i:r.index[key]}
}

const seconds=t=>Number(t).toFixed(1)+'秒'
const when=row=>row.at==null?'第'+row.game+'試合':seconds(row.at)
function remaining(steps,row) {
  const tenths=Math.max(0,Math.round((steps.at(-1).at-(row.until??row.at))*10))
  return Math.floor(tenths/600)+':'+(tenths%600/10).toFixed(1).padStart(4,'0')
}
function action(row) {
  switch(row.kind) {
    case 'start': return row.at==null?'調整を始める4皿':'本番の初期注文'
    case 'retry': return '再挑戦して4皿を確認'
    case 'serve': return '皿'+(row.slot+1)+'に'+fishNames[row.fish]+'を提供'
    case 'order': return '皿'+(row.slot+1)+'に新しい注文'
    case 'rice': return 'シャリ14個が到着'
    case 'end': return '試合終了'
    default: return row.action
  }
}
function nextTicket(row) {
  if(!row.replacement) return '試合終了まで追加注文なし'
  return '次は '+names(row.replacement)+(row.due==null?'':'（'+seconds(row.due)+'に表示）')
}
function left(row) {
  return [...row.ticket].filter((_,j)=>!(row.filled[row.slot]&(1<<j))).join('')
}
function hint(row,setup,last) {
  if(row.complete) return nextTicket(row)
  switch(row.kind) {
    case 'retry': return last?'この4皿で本番に進みます。追加の再挑戦は不要です。':'何も作る前に、4皿すべてが一致するか確認します。'
    case 'start': return row.hint.startsWith('試合途中')?row.hint:'左から皿1、皿2、皿3、皿4です。'
    case 'serve': return '皿'+(row.slot+1)+'の残り　'+names(left(row))
    case 'order': return names(row.replacement)
    case 'rice': return setup?'シャリが届いたことを記録し、残りを提供します。':'補充されたシャリが使えるようになってから次へ進みます。'
    default: return row.hint
  }
}
function symbol(row) {
  if(row.fish!=null) return fish(row.fish)
  const type={retry:'redo',rice:'rice',order:'orders',prep:'edit',end:'done'}
  return icon(type[row.kind]||'play',22)
}
function tab(act,arg,name,on) {
  return `<button type="button" class="row" data-act="${act}" data-val="${arg}" ${active(on)}>${esc(name)}</button>`
}
function tabs(r,g) {
  if(r.guides.length>1) return `<div class="nav-tabs" aria-label="対象の試合">
    ${r.guides.map((guide,i)=>tab('game',i,(i?'再挑戦 '+i+'回':'今の試合')+'　'+num(guide.points)+'点',i===r.game)).join('')}</div>`
  return g.setup?.length?`<div class="nav-tabs" aria-label="予習する区間">
    ${tab('phase','setup','調整',r.setup)}${tab('phase','study','本番',!r.setup)}</div>`:'<h2>本番の手順</h2>'
}
function headline(row,steps,i,setup) {
  if(row.during) return `<div class="move batch-move">
    <div class="line"><span class="move-icon">${symbol(row)}</span>
      <div><h1>${esc(action(row))}</h1><span class="cut-continue">まな板を離れずに続ける</span></div>
    </div>
    ${cutNotes(row)}</div>`
  const after=steps[i+1]
  const order=row.replacement && (row.complete||row.kind==='order')
  const note=hint(row,setup,!after)
  const detail=order?`<div class="line new-order"><span>${row.complete?'次の注文':'新しい注文'}</span>
    ${bites(row.replacement,'medium',true)}
    <span class="sub">${row.complete?(row.due==null?'出るまで待つ':seconds(row.due)+'<span class="time-suffix">に表示</span>'):''}</span></div>`:
    `<p>${esc(note)}</p>`
  return `<div class="move">
    <div class="line"><span class="move-icon">${symbol(row)}</span>
      <h1>${esc(action(row))}</h1>${row.complete?'<span class="complete">完成</span>':''}</div>
    ${detail}</div>`
}
function entry(row,i,compact,on) {
  const actionText=compact?'皿'+(row.slot+1)+'　提供順':action(row)
  const detail=row.during?cutNotes(row):row.complete?
    `<span class="line change">${bites(compact?row.sequence:row.ticket)}${icon('arrow',16)}
      ${row.replacement?bites(row.replacement):'終了'}${row.due!=null?'<small>'+seconds(row.due)+'</small>':''}</span>`:
    row.kind==='order'?bites(row.replacement):row.kind==='serve'?
      '<span class="line change">残り '+bites(left(row))+'</span>':''
  return `<button type="button" class="row move-row" data-act="step" data-val="${i}" ${active(on)}>
      <span class="timing">${when(row)}</span><span class="move-mini">${symbol(row)}</span>
      <span class="line move-text">${esc(actionText)}${row.complete&&!compact?'<span class="complete">完成</span>':''}</span>
      <span class="change">${detail}</span></button>`
}

function frame({r,g,steps,i}) {
  const row=steps[i]
  const prev=r.compact?steps.findLastIndex((step,n)=>step.complete&&n<i):i-1
  const complete=steps.findIndex((step,n)=>step.complete&&n>i)
  const after=steps[r.compact?complete:i+1]
  const switchNow=r.setup&&!steps[i+1]
  const elapsed=row.until!=null?row.at.toFixed(1)+'〜'+seconds(row.until):seconds(row.at)
  const upcoming=after?`<span class="line next-up"><small>${r.compact?'次の完成':'次の手'}</small>
    ${after.at!=null?seconds(after.at):''} ${esc(action(after))}</span>`:''
  return `<div class="line play-time"><h2>第${row.game}試合</h2>
      ${r.setup?'<span class="sub">調整の予習</span>':
        `<span class="line">${icon('clock',17)}経過 ${elapsed}</span><span class="sub">残り ${remaining(steps,row)}</span>`}
      <span class="grow"></span><span>${g.paces?.length?'暗記なしの一例':'本番の基準'} <b>${num(g.points)} 点</b></span></div>
    ${board(row.board,row)}
    ${headline(row,steps,i,r.setup)}
    <div class="line move-controls">
      ${button('first','初期局面','redo','plain slim','','title="初期局面" aria-label="初期局面" '+disabled(!i))}
      ${button('prev','前へ','left','secondary','','aria-label="前へ" '+disabled(prev<0))}
      <span class="fraction">${i+1} / ${steps.length}</span>
      <button type="button" class="mini-return" data-act="locate" aria-label="今の手へ戻る">今の手へ</button>
      ${switchNow?button('phase','本番へ','arrow','primary','study'):button('next','次へ','right','primary','','aria-label="次へ" '+disabled(!after))}
      ${r.compact?'':button('completion','次の皿完成','done','slim','',disabled(complete<0))}
      <span class="grow"></span>${upcoming}</div>`
}

function viewTab(mode,label,symbol,on) {
  return `<button type="button" class="row" data-act="view" data-val="${mode}" ${active(on)}>
    ${icon(symbol,17)}${label}</button>`
}

export function reviewView(s) {
  const view=current(s)
  const {r,g,steps,i}=view
  const header=`<div class="line study-tabs">${tabs(r,g)}
      ${s.studyView==='stock'?`<small class="stock-round">${roundLabel(r,g,steps[i])}</small>`:''}
      <span class="grow"></span>${button('copy','手順をコピー','copy','plain slim')}
      ${button('nav','戻る','back','slim',r.origin)}</div>`
  const modes=`<div class="nav-tabs" role="group" aria-label="手順の表示方法">
        ${viewTab('horizontal','タイムライン','timeline',s.studyView==='horizontal')}
        ${viewTab('stock','変化表','grid',s.studyView==='stock')}
        ${viewTab('vertical','縦一覧','list',s.studyView==='vertical')}
      </div>`
  if(s.studyView==='stock') return header+stockView(view,modes)
  const list=s.studyView==='horizontal'?timeline(steps,i,r.compact,action):
    `<div class="move-list" aria-label="${r.compact?'完成した皿の提供順と次の注文':'すべての手順'}">
      ${steps.map((step,j)=>!r.compact||step.complete?entry(step,j,r.compact,i===j):'').join('')}</div>`
  return `${header}
    <div class="study-frame">${frame(view)}</div>
    <div class="line study-index">
      ${modes}
      ${button('compact',r.compact?'全手順へ':'完成一覧','','slim','',disabled(!steps.some(row=>row.complete)))}
      <span class="grow"></span>
      ${s.studyView==='horizontal'?panControls():'<small class="key-tip">← → キーで移動</small>'}
    </div>
    ${list}
    <div class="line sub legend"><span>${g.paces?.length?'＋0.30秒の例です。実際の注文に合わせてください。':'緑は今回の提供、チェックは提供済みです。'}</span>
      <span class="grow"></span><span>予習を進めても照合位置は変わりません。</span></div>`
}

export function revealStep(app) {
  if(app.s.studyView==='stock') return bindStock()
  if(app.s.studyView==='horizontal') {
    const {steps,i}=current(app.s)
    bindTimeline(steps,i,(to,source)=>move(app,to,source))
    return
  }
  const list=document.querySelector('.move-list')
  const mark=list?.querySelector('[aria-current]')
  if (!mark) return
  const prev=mark.previousElementSibling
  const before=prev && list.clientWidth>640 && prev.offsetHeight+mark.offsetHeight<=list.clientHeight
  list.scrollTop=before?prev.offsetTop:mark.offsetTop
}

function copyText(g) {
  const text=[g.example?'予習の見本':'スコアアタック',`本番　第${g.round}試合　${g.paces?.length?'暗記なしの一例（＋0.30秒）':'基準'} ${num(g.points)}点`,
    plateNames(g.orders)]
  for (const [label,steps] of [['調整',g.setup],['本番',g.study]]) {
    if(!steps?.length) continue
    text.push('','【'+label+'】')
    steps.forEach((row,i)=>{
      const detail=['start','retry'].includes(row.kind)?plateNames(row.board):hint(row,label==='調整',i===steps.length-1)
      text.push(when(row)+'　'+action(row)+(row.complete?'　完成':'')+'　'+detail)
    })
  }
  return text.join('\n')
}

function move(app,to,source='key') {
  const view=current(app.s)
  const {r,key,steps,i}=view
  if(to<0||to>=steps.length) return
  r.position=null
  r.index[key]=to
  const row=steps[to]
  const exitFilter=r.compact&&!row.complete
  if(exitFilter) r.compact=false
  // Keep the scroll area, active pointer and time slider alive across steps.
  if(app.s.studyView==='horizontal'&&!exitFilter&&source!=='filter') {
    if(to!==i) {
      const frameBox=document.querySelector('.study-frame')
      const focus=frameBox.contains(document.activeElement)?document.activeElement.dataset.act:null
      frameBox.innerHTML=frame({...view,i:to})
      if(focus) {
        const target=frameBox.querySelector(`[data-act="${focus}"]:enabled`)
        const replacement=frameBox.querySelector('[data-act="phase"],[data-act="next"]:enabled,[data-act="prev"]:enabled')
        ;(target||replacement)?.focus({preventScroll:true})
      }
    }
    showCue(steps,to,source)
  } else app.paint()
  if(to!==i) document.getElementById('announcer').textContent=when(row)+' '+action(row)+' '+hint(row,r.setup,to===steps.length-1)
}

export function reviewKey(app,keyName) {
  const commands={ArrowLeft:'prev',ArrowRight:'next',Home:'first',End:'last'}
  if(app.s.studyView==='stock') Object.assign(commands,{ArrowUp:'prev',ArrowDown:'next'})
  const cmd=commands[keyName]
  if(!cmd) return false
  reviewAction(app,cmd)
  return true
}

export async function reviewAction(app,act,val) {
  const view=current(app.s)
  const {r,steps,i,g}=view
  if(app.s.studyView==='stock'&&stockAction(app,view,act,val)) return
  switch(act) {
    case 'copy': {
      const text=copyText(g)
      try {
        await navigator.clipboard.writeText(text)
        app.toast('手順をネタ名でコピーしました。')
      } catch {
        app.dialog('手順をコピー','<textarea rows="11" aria-label="手順" readonly>'+esc(text)+'</textarea>')
        document.querySelector('dialog textarea').select()
      }
      return
    }
    case 'phase':
      r.setup=val==='setup'
      r.compact=false
      return app.paint({top:true})
    case 'game':
      r.position=null
      r.game=Number(val)
      r.index.study=0
      r.compact=false
      return app.paint({top:true})
    case 'view':
      if(app.s.studyView===val) return
      if(val==='stock') r.compact=false
      app.s.studyView=val
      return app.paint({top:true,focus:'[data-act="view"][aria-current]'})
    case 'pan': return pan(Number(val))
    case 'locate': return showCue(steps,i)
    case 'step': return move(app,Number(val),'click')
    case 'prev': return move(app,r.compact?steps.findLastIndex((row,j)=>j<i&&row.complete):i-1)
    case 'next':
      if(r.compact) return reviewAction(app,'completion')
      if(r.setup&&i===steps.length-1) return reviewAction(app,'phase','study')
      return move(app,i+1)
    case 'first': return move(app,0)
    case 'last': return move(app,r.compact?steps.findLastIndex(row=>row.complete):steps.length-1)
    case 'completion': return move(app,steps.findIndex((row,j)=>j>i&&row.complete))
    case 'compact': {
      r.compact=!r.compact
      if(r.compact&&!steps[i].complete) {
        const next=steps.findIndex((row,j)=>j>i&&row.complete)
        return move(app,next>=0?next:steps.findLastIndex(row=>row.complete),'filter')
      }
      return app.paint()
    }
  }
}
