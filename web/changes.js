// An event has two positions: its own simulator tick, and the last visible
// board in the rehearsal. Do not assume there is one board per inventory event.
import {active, bites, cutNotes, button, disabled, esc, fish, fishNames, icon, names, num, smallButton} from './ui.js'

const groups=[
  ['切る前',[0,1,2]],['切り身',[9,10,11]],['そのまま使うネタ',[3,4,5,6]],['シャリ・海苔',[7,8]]
]
const resources=groups.flatMap(([,items])=>items)
const shortName=id=>id===7?'シャリ':id===8?'海苔':fishNames[id>=9?id-9:id]
const fullName=id=>shortName(id)+(id<3?'（切る前）':id>=9?'の切り身':'')
const picture=id=>id===7?icon('rice',22):id===8?icon('nori',22):fish(id>=9?id-9:id)
const seconds=t=>t.toFixed(1)+'秒'
const assembly=kind=>['take','make','wrap'].includes(kind)
const refill=row=>row.resource!=null||row.during?.some(e=>e.resource!=null)
const scene=(steps,row)=>row.board?{...steps[row.step],...row}:steps[row.step]

function groupEvents(events,steps,detail) {
  const result=[]
  for(const [n,ev] of events.entries()) {
    const prev=result.at(-1)
    // The simulator marks both the slices and any automatic arrivals within
    // a continuous visit. Assembly still stops at an intervening event.
    const batch=ev.part!=null&&prev?.part!=null&&prev.step===ev.step
    const piece=prev&&assembly(prev.kind)&&prev.fish===ev.fish&&['make','wrap','serve'].includes(ev.kind)
    const merge=!detail&&(batch||piece)
    const first=merge?prev.first:n
    const row={...ev,first,last:n,begin:events[first].at,before:events[first-1]?.stock,
      count:batch&&merge?ev.part:1}
    if(ev.part!=null) {
      if(detail) row.total=steps[ev.step].count
      else row.during=steps[ev.step].during
    }
    if(merge) {
      result.pop()
      if(ev.kind==='wrap') row.kind='make'
    }
    result.push(row)
  }
  return result
}

const cached=new WeakMap()
function state({r,g,key,i,steps}) {
  const events=r.setup?g.setupEvents:g.events
  if(!cached.has(events)) cached.set(events,[groupEvents(events,steps,false),groupEvents(events,steps,true)])
  const rows=cached.get(events)[r.detail?1:0]
  const {position}=r
  let index=position?.events===events?
    rows.findIndex(x=>x.step===i&&x.first<=position.tick&&x.last>=position.tick):-1
  if(index<0) index=rows.findIndex(x=>x.step===i)
  return {r,g,key,steps,events,rows,index}
}

function words(row) {
  const f=fishNames[row.fish], plate='皿'+(row.slot+1)
  switch(row.kind){
    case 'start':return row.stock?'初期注文':'現在の注文'
    case 'retry':return '再挑戦'
    case 'prep':return f+'をそぐ'
    case 'cut':return row.total>1?f+' '+row.part+'/'+row.total+'枚':f+'を'+row.count+'枚切る'
    case 'take':return f+'を取る'
    case 'make':return f+'を握る'
    case 'wrap':return '海苔を巻く'
    case 'serve':return f+' → '+plate
    case 'order':return plate+' 新しい注文'
    case 'rice':case 'refill':return shortName(row.resource)+'補充'
    case 'end':return '試合終了'
  }
}
function art(row) {
  if(row.resource!=null) return picture(row.resource)
  if(row.kind==='wrap') return icon('nori',21)
  if(row.fish!=null) return fish(row.fish)
  return icon(({start:'play',end:'trophy',retry:'redo',order:'orders'})[row.kind],19)
}
function changed(row) {
  if(!row.before||!row.stock||row.kind==='retry') return []
  return resources.filter(id=>row.stock[id]!==row.before[id])
}
function primary(row,step) {
  if(row.kind==='serve') return '皿'+(row.slot+1)+'に'+fishNames[row.fish]+'を提供'
  if(row.kind==='cut'&&row.total>1) return fishNames[row.fish]+'の'+row.part+'枚目（全'+row.total+'枚）'
  if(row.kind==='prep') return fishNames[row.fish]+'のそぎ切り'
  if(row.kind==='order') return '皿'+(row.slot+1)+'に新しい注文'
  if(row.kind==='retry') return '第'+step.game+'試合へ再挑戦'
  if(row.kind==='start'&&!row.stock) return '試合途中の注文'
  if(row.kind==='refill') return fullName(row.resource)+'を補充'
  if(row.kind==='rice') return 'シャリを14個補充'
  if(row.kind==='take') return fishNames[row.fish]+'の切り身を取る'
  return words(row)
}
function explanation(row,step,setup) {
  if(row.kind==='start') return !row.stock?'提供済みのネタと在庫は不明です。何も作らず再挑戦します。':
    setup?'1枚ずつ切り、注文の入れ替わりを待ちます。':'左から皿1〜4。数字は操作直後の残りです。'
  if(row.kind==='retry') return '在庫は初期値に戻ります。4皿すべてを確認します。'
  if(row.kind==='end') return '提供 '+step.served+'貫　完成 '+step.completed+'皿'
  if(row.kind==='prep') return '下ごしらえです。まだ切り身は増えません。'
  if(row.during) return cutNotes(row)
  if(row.total&&row.kind!=='cut') return (row.replacement?bites(row.replacement):'')+
    fishNames[step.fish]+'はあと'+(row.total-row.part)+'枚。切り続けます。'
  if(row.kind==='cut'||row.kind==='take') return '切り身トレー　'+row.stock.slice(9).reduce((a,b)=>a+b,0)+' / 10 枚'
  if(row.kind==='make') return '握っている途中です。皿に載せるまで注文は変わりません。'
  if(row.kind==='wrap') return fishNames[row.fish]+'の軍艦に海苔を1枚使います。'
  if(refill(row)) return row.ready!=null?seconds(row.ready)+'から使用できます。':
    row.resource<3?'切る前の材料が届きました。切り身の数は変わりません。':'ケースに新しいネタが届きました。'
  if(row.kind==='order') return bites(step.replacement)+' '+esc(names(step.replacement))
  if(step.complete) return step.replacement?'次の注文 '+bites(step.replacement)+(step.due!=null?'　'+seconds(step.due)+'に表示':''):'この皿の注文はここまでです。'
  const left=[...step.ticket].filter((_,i)=>!(step.filled[row.slot]&(1<<i))).join('')
  return '皿'+(row.slot+1)+'の残り '+bites(left)+' '+esc(names(left))
}

function summary({rows,index,steps,r}) {
  const row=rows[index], step=scene(steps,row)
  const time=!row.stock?'経過不明':row.begin===row.at?seconds(row.at):seconds(row.begin)+' 〜 '+seconds(row.at)
  // When a refill also changes stock, the heading already names the fish.
  const edits=changed(row)
  const label=id=>row.kind==='cut'&&edits.length>2&&id===row.fish?'切る前':
    row.kind==='cut'&&edits.length>2&&id===row.fish+9?'切り身':fullName(id)
  const changes=edits.map(id=>`<span class="stock-pair" data-id="${id}">
      <span>${esc(label(id))}</span>
      <b>${row.before[id]} ${icon('arrow',16)} <strong class="${row.stock[id]>row.before[id]?'plus':'minus'}">${row.stock[id]}</strong></b>
    </span>`).join('')
  return `<div class="stock-lead"><span class="stock-art">${art(row)}</span>
    <div><div class="line"><small>${time}</small><h1>${esc(primary(row,step))}</h1>
    ${row.kind==='serve'&&step.complete?'<span class="complete">完成</span>':''}</div>
    <div class="stock-note">${explanation(row,step,r.setup)}</div></div>
    </div>
    <div class="stock-diffs">${changes||`<small>${row.kind==='retry'?'在庫リセット':row.kind==='start'?(row.stock?'開始時の在庫':'在庫は未確認'):'在庫の変化なし'}</small>`}</div>`
}

// Keep each ticket in its original left-to-right order. The filled bit
// identifies the actual copy of a repeated ingredient, not just its type.
function ticket(step,slot,recent=-1) {
  const order=step.board[slot], bits=step.filled[slot]
  const label=[...order].map((f,j)=>fishNames[f]+(bits&(1<<j)?' 提供済み':'')).join('、')
  if(bits===7) return '<span class="waiting" aria-label="注文待ち">待ち</span>'
  return `<span class="stock-ticket" title="${esc(label)}" role="img" aria-label="${esc(label)}">${[...order].map((f,j)=>{
    const done=bits&(1<<j)
    return `<span class="${done?j===recent?'done just-now':'done':''}">${done?icon('check',15):fish(f)}</span>`
  }).join('')}</span>`
}

function plateCell(row,step,p) {
  const during=row.during?.find(e=>e.slot===p)
  if(during) return `<td class="plate-cell new mid-order">${ticket(step,p)}<small>${seconds(during.at)}</small></td>`
  const touched=row.slot===p
  const fresh=touched&&row.kind==='order'
  const done=touched&&step.complete
  const key=fresh?'new':done?'finished':touched?'touched':['start','retry'].includes(row.kind)?'initial':''
  return `<td class="plate-cell ${key}">${done?icon('check',15)+'完成':ticket(step,p,touched?step.marked:-1)}</td>`
}

function amount(row,id,edits) {
  const count=row.stock?.[id]
  const affected=edits.includes(id)
  const prev=affected?row.before[id]:null
  const label=fullName(id)+' '+(affected?prev+'から':'')+(count??'不明')
  return `<td data-ingredient="${id}" class="amount${affected?count>prev?' plus':' minus':count===0?' empty':''}"
    title="${esc(label)}" aria-label="${esc(label)}"><span>${affected?`<span class="old">${prev}→</span>`:''}${count??'―'}</span></td>`
}

function tableRow(row,n,{steps,index}) {
  const step=scene(steps,row), edits=changed(row), on=n===index
  const status=row.kind==='serve'&&step.complete?' 完成':''
  const title=[row.stock?seconds(row.at):'経過不明',primary(row,step)+status, ...(row.during?[step.hint]:[]),...edits.map(id=>fullName(id)+row.before[id]+'から'+row.stock[id])].join('、')
  return `<tr data-kind="${row.kind}" ${active(on)}>
    <th scope="row"><button type="button" data-act="stock-row" data-val="${n}" tabindex="${on?0:-1}" aria-label="${esc(title)}">
      <span class="event-time">${row.kind==='retry'||!row.stock?'第'+step.game+'試合':seconds(row.at)}</span>
      <span class="stock-task">${art(row)}<span>${esc(words(row))}</span></span>
    </button></th>
    ${[0,1,2,3].map(p=>plateCell(row,step,p)).join('')}
    ${resources.map(id=>amount(row,id,edits)).join('')}</tr>`
}

function snapshot({rows,index,steps}) {
  const row=rows[index], step=scene(steps,row)
  return `<th scope="row"><span class="time-header">${row.stock?seconds(row.at):'―'}</span>${row.stock?'選択時の残り':'照合した注文'}</th>
    ${[0,1,2,3].map(p=>`<td>${ticket(step,p)}</td>`).join('')}
    ${resources.map(id=>`<td>${row.stock?.[id]??'―'}</td>`).join('')}`
}

function headers(view) {
  return `<thead><tr>
    <th rowspan="2" scope="col"><span class="time-header">経過</span>行動・できごと</th>
    <th colspan="4" scope="colgroup" data-band="orders">注文</th>
    ${groups.map(([title,list],i)=>`<th colspan="${list.length}" scope="colgroup" data-band="${i}">${title}</th>`).join('')}
    </tr><tr>
      ${[1,2,3,4].map(i=>`<th scope="col">皿 ${i}</th>`).join('')}
      ${resources.map(id=>`<th scope="col" title="${fullName(id)}"><span>${picture(id)}</span>${shortName(id)}</th>`).join('')}
    </tr><tr class="stock-now">${snapshot(view)}</tr></thead>`
}

function toolbar({rows,index,r,steps}) {
  const canComplete=rows.slice(index+1).some(row=>row.kind==='serve'&&steps[row.step].complete)
  const canRefill=rows.slice(index+1).some(refill)
  return `<div class="stock-stepper">
    ${smallButton('first','初期局面','redo','',disabled(!index))}
    ${smallButton('prev','前の行','up','',disabled(index===0))}
    <button type="button" class="stock-number" title="選択行へ戻る" data-act="stock-locate" aria-label="選択行へ戻る">${index+1} / ${rows.length}</button>
    ${smallButton('next','次の行','down','',disabled(index===rows.length-1))}
    </div>
    ${button('completion','次の完成','done','slim','',disabled(!canComplete))}
    ${r.setup&&index===rows.length-1?button('phase','本番へ','arrow','slim primary','study'):
      button('stock-refill','次の補充','refresh','slim','',disabled(!canRefill))}
`
}

export function roundLabel(r,g,step) {
  return '第'+step.game+'試合 · '+(r.setup?'調整の目安':'本番 '+num(g.points)+'点')
}

export function stockView(view,modes) {
  const v=state(view)
  return `<div class="stock-tools">
    <div class="line study-index stock-index">${modes}</div>
    <div class="stock-options">${stockOptions(v.r)}</div>
    <div class="line stock-toolbar">${toolbar(v)}</div>
    </div>
    <div class="stock-summary">${summary(v)}</div>
    <div class="stock-jumps" role="group" aria-label="表示する列">
      ${['注文','切る前','切り身','ネタ','シャリ・海苔'].map((label,i)=>
        `<button type="button" class="row" data-act="stock-band" data-val="${i?i-1:'orders'}">${label}</button>`).join('')}
    </div>
    <div class="stock-scroll${v.r.allStocks?' dense':''}" tabindex="-1">
      <table class="stock-table" aria-label="時系列で見る注文と在庫の変化" aria-describedby="stock-help">
        <colgroup><col class="task-col"></colgroup>
        <colgroup><col span="4" class="order-col"></colgroup>
        ${groups.map(([,ids])=>`<colgroup><col class="band-${ids.length}" span="${ids.length}"></colgroup>`).join('')}
        ${headers(v)}<tbody>${v.rows.map((row,n)=>tableRow(row,n,v)).join('')}</tbody>
      </table>
    </div>
    <div class="stock-legend" id="stock-help"><span>${icon('check',15)} 提供済み</span>
      <span class="plus">増加</span><span class="minus">消費</span><span>数字は行動後の残り</span>
      <span class="grow"></span><span class="key-tip">↑ ↓ で移動　·　行を選んで詳細を表示</span>
    </div>`
}

function stockOptions(r) {
  return `<button type="button" class="btn slim plain stock-detail" data-act="stock-all" aria-label="全マス表示"
    aria-pressed="${!!r.allStocks}" title="変わらない注文と在庫もすべての行に表示">
    <span class="tick-box">${r.allStocks?icon('check',14):''}</span><span>全マス<span class="opt-long">表示</span></span></button>
    <button type="button" class="btn slim plain stock-detail" data-act="stock-detail" aria-label="1動作ずつ表示"
    aria-pressed="${!!r.detail}" title="切る・取る・握る・巻く・提供を1動作ずつ表示">
    <span class="tick-box">${r.detail?icon('check',14):''}</span><span class="opt-long">1動作ずつ</span><span class="opt-short">詳細</span></button>`
}

function showBand(box) {
  if(box.scrollWidth<=box.clientWidth+1) return
  const columns=[...box.querySelectorAll('[data-band]')]
  const first=box.querySelector('th').getBoundingClientRect().right
  const nearest=columns.reduce((a,b)=>Math.abs(a.getBoundingClientRect().left-first)<=Math.abs(b.getBoundingClientRect().left-first)?a:b)
  const atEnd=box.scrollLeft+box.clientWidth>=box.scrollWidth-2
  const chosen=columns.find(col=>col.dataset.band===box.dataset.chosenBand)
  const edge=box.getBoundingClientRect().left+box.clientWidth
  const bounds=chosen?.getBoundingClientRect()
  const activeBand=bounds&&bounds.left>=first-1&&bounds.right<=edge+1?chosen:atEnd?columns.at(-1):nearest
  for(const b of document.querySelectorAll('[data-act="stock-band"]')) {
    if(b.dataset.val===activeBand.dataset.band) b.setAttribute('aria-current','true')
    else b.removeAttribute('aria-current')
  }
}

function reveal(box,row,center) {
  const top=box.querySelector('thead').getBoundingClientRect().bottom
  const bottom=box.getBoundingClientRect().top+box.clientHeight
  const rect=row.getBoundingClientRect()
  const height=bottom-top
  if(center) box.scrollTop+=rect.top-top-Math.floor(.35*height/rect.height)*rect.height
  else if(rect.top<top) box.scrollTop+=rect.top-top
  else if(rect.bottom>bottom) box.scrollTop+=rect.bottom-bottom
}

export function bindStock() {
  const box=document.querySelector('.stock-scroll')
  if(!box) return
  const body=box.querySelector('tbody')
  const current=body.querySelector('[aria-current]')
  if(!body.onclick) {
    body.onclick=e=>{
      if(!e.target.closest('button')&&!getSelection()?.toString()) e.target.closest('tr')?.querySelector('button').click()
    }
    let left=box.scrollLeft
    box.onscroll=()=>{
      if(left===box.scrollLeft) return
      left=box.scrollLeft
      showBand(box)
    }
    // Some browsers do not snap to sticky table cells on a swipe.
    box.onscrollend=()=>{
      if(!box.scrollLeft||box.scrollLeft+box.clientWidth>=box.scrollWidth-1) return
      const width=box.querySelector('[data-band]').getBoundingClientRect().width
      const snapped=Math.round(box.scrollLeft/width)*width
      if(Math.abs(snapped-box.scrollLeft)>1) box.scrollLeft=snapped
    }
  }
  showBand(box)
  if(current) reveal(box,current,true)
}

function select(v,to,center=false) {
  const {rows,index,steps,r,events,key}=v
  if(to<0||to>=rows.length) return
  const row=rows[to]
  const box=document.querySelector('.stock-scroll')
  const body=box.querySelector('tbody')
  const button=body.rows[to].querySelector('button')
  if(to!==index){
    const bar=document.querySelector('.stock-toolbar')
    const focus=bar.contains(document.activeElement)?document.activeElement.dataset.act:null
    r.index[key]=row.step
    r.position={events,tick:row.last}
    body.rows[index].removeAttribute('aria-current')
    body.rows[index].querySelector('button').tabIndex=-1
    body.rows[to].setAttribute('aria-current','true')
    button.tabIndex=0
    if(body.contains(document.activeElement)) button.focus({preventScroll:true})
    v.index=to
    document.querySelector('.stock-summary').innerHTML=summary(v)
    box.querySelector('.stock-now').innerHTML=snapshot(v)
    document.querySelector('.stock-round').textContent=roundLabel(v.r,v.g,steps[row.step])
    bar.innerHTML=toolbar(v)
    if(focus) (bar.querySelector(`[data-act="${focus}"]:enabled`)||bar.querySelector('[data-act="stock-locate"]')).focus({preventScroll:true})
    document.getElementById('announcer').textContent=button.getAttribute('aria-label')
  }
  reveal(box,body.rows[to],center)
}

export function stockAction(app,view,act,val) {
  const v=state(view), {r,rows,index,events,steps}=v
  switch(act) {
    case 'stock-all': {
      r.allStocks=!r.allStocks
      document.querySelector('.stock-scroll').classList.toggle('dense',r.allStocks)
      document.querySelector('.stock-options').innerHTML=stockOptions(r)
      document.querySelector('[data-act="stock-all"]').focus({preventScroll:true})
      break
    }
    case 'stock-detail': {
      // On expansion, show what happened between the two slices.
      const row=rows[index]
      const tick=row.during?events.findIndex((e,n)=>n>=row.first&&n<row.last&&e.kind!=='cut'):row.last
      r.detail=!r.detail
      const next=cached.get(events)[r.detail?1:0].find(e=>e.first<=tick&&tick<=e.last)
      r.index[v.key]=next.step
      r.position={events,tick}
      const box=document.querySelector('.stock-scroll')
      const left=box.scrollLeft
      app.paint()
      const fresh=document.querySelector('.stock-scroll')
      if(box.dataset.chosenBand) fresh.dataset.chosenBand=box.dataset.chosenBand
      fresh.scrollLeft=left
      showBand(fresh)
      break
    }
    case 'stock-band': {
      const box=document.querySelector('.stock-scroll')
      const head=box.querySelector(`[data-band="${val}"]`)
      box.dataset.chosenBand=val
      box.scrollLeft+=head.getBoundingClientRect().left-box.querySelector('th').getBoundingClientRect().right
      showBand(box)
      break
    }
    case 'stock-locate':select(v,index,true);break
    case 'stock-row':select(v,Number(val));break
    case 'prev':select(v,index-1);break
    case 'next':select(v,index+1);break
    case 'first':select(v,0,true);break
    case 'last':select(v,rows.length-1,true);break
    case 'completion':select(v,rows.findIndex((e,n)=>n>index&&e.kind==='serve'&&steps[e.step].complete),true);break
    case 'stock-refill':select(v,rows.findIndex((e,n)=>n>index&&refill(e)),true);break
    default:return false
  }
  return true
}
