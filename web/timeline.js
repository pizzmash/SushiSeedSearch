// Cards are equally spaced, including events which share a timestamp.
// The ruler below the cards uses actual match time. Browsing the strip never
// changes the selected step, or the live observation session.
import {active, bites, esc, fish, fishNames, icon, names, smallButton} from './ui.js'

function timestamp(row,index) {
  if(row.during) return row.at.toFixed(1)+'〜'+row.until.toFixed(1)+'秒'
  if(row.at!=null) return row.at.toFixed(1)+'秒'
  return row.kind==='start'||row.kind==='retry'?'第'+row.game+'試合':'手順 '+(index+1)
}
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const type=row=>row.complete?'complete':row.kind

function visual(row,compact) {
  const plate='皿'+(row.slot+1)
  if(compact) {
    return `<span class="cue-caption">${plate} の提供順</span>${bites(row.sequence)}
      <span class="cue-tag">${row.replacement?(row.due==null?'次の注文':row.due.toFixed(1)+'秒に入替'):'追加なし'}</span>
      ${row.replacement?bites(row.replacement):icon('done',24)}`
  }
  let picture,title,tag
  if(row.fish!=null) {
    picture=fish(row.fish)
    title=fishNames[row.fish]
    if(row.kind==='prep') tag='そぎ切り'
    else if(row.kind==='cut') {
      tag=row.count+'枚切る'
      if(row.during) {
        const orders=row.during.filter(e=>e.kind==='order').length
        const note=!orders?'補充あり':orders<row.during.length?'注文・補充':orders===1?'注文あり':'注文'+orders+'件'
        tag+=`<span class="cue-arrival">${note}</span>`
      }
    }
    else tag=plate+(row.complete?' 完成':'に提供')
  } else if(row.kind==='order') {
    picture=bites(row.replacement)
    title=plate
    tag='新しい注文'
  } else if(row.kind==='rice') {
    picture=icon('rice',36); title='シャリ'; tag='14個補充'
  } else if(row.kind==='retry') {
    picture=icon('redo',34); title='再挑戦'; tag='4皿を確認'
  } else if(row.kind==='start') {
    picture=icon('play',32); title=row.at==null?'調整開始':'本番開始'; tag='初期注文'
  } else {
    picture=icon('trophy',34); title='試合終了'; tag='結果を確認'
  }
  return `<span class="cue-art">${picture}</span><span class="cue-caption">${title}</span>
    <span class="cue-tag">${tag}</span>`
}

function cue(row,index,selected,compact,describe) {
  const title=timestamp(row,index)+'　'+(compact?'皿'+(row.slot+1)+'の提供順　'+names(row.sequence):describe(row))
    +(row.during?'　'+row.hint:'')+(row.complete?'　完成':'')+(row.replacement?'　'+(row.complete?'次は':'')+names(row.replacement):'')
  return `<button type="button" class="row move-row cue" data-kind="${type(row)}"
      data-act="step" data-val="${index}" tabindex="${selected?0:-1}" ${active(selected)}
      title="${esc(title)}" aria-label="${esc(title)}">
    <span class="timing">${timestamp(row,index)}</span><span class="wire" aria-hidden="true"></span>
    ${visual(row,compact)}</button>`
}

export function panControls() {
  return `<div class="pan-buttons">
    <small>ドラッグ・ホイールで横移動</small>
    <button type="button" class="btn plain slim return-cue" data-act="locate" aria-label="今の手へ戻る" title="今の手へ戻る" hidden>${icon('pin',15)}今の手へ</button>
    ${smallButton('pan','前の区間を表示','left',-1)}
    ${smallButton('pan','次の区間を表示','right',1)}
    </div>`
}

function ruler(steps,index) {
  const end=steps.at(-1).at
  if(!end) return ''
  const t=Math.round(steps[index].at*10)
  const ticks=Array.from({length:7},(_,n)=>`<span>${clock(n*end/6)}</span>`).join('')
  return `<div class="ruler"><div class="ruler-line">
      <progress aria-hidden="true" max="${Math.round(end*10)}" value="${t}"></progress>
      <input type="range" aria-label="経過時間で手順を選ぶ" aria-valuetext="${timestamp(steps[index])}"
        min="0" max="${Math.round(end*10)}" step="1" value="${t}">
    </div><div class="ruler-labels" aria-hidden="true">${ticks}</div></div>`
}

export function timeline(steps,index,compact,describe) {
  return `<div class="move-list rail ${compact?'rail-compact':''}">
    <div class="strip-scroll" role="group" aria-label="${compact?'完成した皿の提供順と次の注文':'手順のタイムライン'}"
      aria-describedby="rail-help" tabindex="-1">${steps.map((row,n)=>
        !compact||row.complete?cue(row,n,n===index,compact,describe):'').join('')}</div>
    ${ruler(steps,index)}
    <span class="sr" id="rail-help">左右キーで手順を選べます。横にスクロールして見たい手順を選んでください。</span>
  </div>`
}

function refreshButtons(track) {
  const group=document.querySelector('.pan-buttons')
  if(!group||!track.isConnected) return
  const max=track.scrollWidth-track.clientWidth
  const selected=track.querySelector('[aria-current]')
  const start=track.scrollLeft
  group.hidden=max<2
  group.querySelector('[data-val="-1"]').disabled=start<1
  group.querySelector('[data-val="1"]').disabled=start>=max-1
  group.querySelector('.return-cue').hidden=selected.offsetLeft>=start-1&&
    selected.offsetLeft+selected.offsetWidth<=start+track.clientWidth+1
}

function panByMouse(track) {
  let start=null,dragging=false
  track.onpointerdown=e=>{
    dragging=false
    if(e.pointerType!=='mouse'||e.button!==0) return
    start={x:e.clientX,left:track.scrollLeft}
  }
  track.onpointermove=e=>{
    if(!start||!(e.buttons&1)) return
    const dx=e.clientX-start.x
    if(!dragging&&Math.abs(dx)>5) {
      dragging=true
      track.setPointerCapture(e.pointerId)
      track.classList.add('dragging')
    }
    if(dragging) track.scrollLeft=start.left-dx
  }
  track.onpointerup=track.onpointercancel=track.onlostpointercapture=()=>{
    start=null
    track.classList.remove('dragging')
  }
  track.onclick=e=>{
    if(dragging&&e.detail) {
      e.stopPropagation()
      dragging=false
    }
  }
  track.onwheel=e=>{
    if(e.ctrlKey||e.metaKey||e.deltaX||!e.deltaY) return
    const amount=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?track.clientWidth:1)
    const old=track.scrollLeft
    track.scrollLeft+=amount
    if(track.scrollLeft!==old) e.preventDefault()
  }
}

const instant=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
function align(track,button,source) {
  // Keep an earlier event on screen for context, leaving most space for later
  // events. On narrow screens the current event leads the strip.
  const left=button.offsetLeft
  const width=button.offsetWidth
  const view=track.clientWidth
  const current=track.scrollLeft
  const stride=track.children[1]?.offsetLeft||width
  let goal=view>=stride*3.5&&button.previousElementSibling?button.previousElementSibling.offsetLeft:left
  if(source==='click') {
    if(left>=current-1&&left+width<=current+view+1) return
    goal=left<current?left:left+width-view
  }
  const smooth=source==='key'&&!instant()&&Math.abs(goal-current)<=stride*1.1
  track.scrollTo({left:goal,behavior:smooth?'smooth':'instant'})
}

export function pan(direction) {
  const track=document.querySelector('.strip-scroll')
  if(!track) return
  const nodes=track.children
  const stride=nodes[1]?.offsetLeft||track.clientWidth
  const n=Math.max(1,Math.round(track.clientWidth/stride)-1)
  const start=Math.round(track.scrollLeft/stride)
  const target=Math.min(nodes.length-1, Math.max(0,start+n*direction))
  track.scrollTo({left:nodes[target].offsetLeft,behavior:instant()?'instant':'smooth'})
}

export function showCue(steps,index,source='jump') {
  const track=document.querySelector('.strip-scroll')
  if(!track) return
  const old=track.querySelector('[aria-current]')
  const button=track.querySelector(`[data-val="${index}"]`)
  if(!button) return
  if(old!==button) {
    old.removeAttribute('aria-current')
    old.tabIndex=-1
    button.setAttribute('aria-current','true')
    button.tabIndex=0
    if(track.contains(document.activeElement)) button.focus({preventScroll:true})
  }
  const range=document.querySelector('.ruler input')
  if(range) {
    const value=Math.round(steps[index].at*10)
    if(source!=='seek') range.value=value
    range.setAttribute('aria-valuetext',timestamp(steps[index]))
    document.querySelector('.ruler progress').value=range.value
  }
  align(track,button,source)
  refreshButtons(track)
}

export function bindTimeline(steps,index,select) {
  const track=document.querySelector('.strip-scroll')
  if(!track) return
  if(!track.onscroll) {
    track.onscroll=()=>refreshButtons(track)
    panByMouse(track)
    const range=document.querySelector('.ruler input')
    if(range) {
      const visible=Array.from(track.children,c=>Number(c.dataset.val))
      range.oninput=()=>{
        const target=range.valueAsNumber/10
        // A batch occupies the interval from its first to its last slice.
        const distance=({at,until=at})=>Math.max(0,at-target,target-until)
        const nearest=visible.reduce((a,b)=>distance(steps[a])<=distance(steps[b])?a:b)
        select(nearest,'seek')
      }
      range.onchange=()=>{
        const n=Number(track.querySelector('[aria-current]').dataset.val)
        showCue(steps,n)
      }
      range.onkeydown=e=>{
        if(!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Home','End'].includes(e.key)) return
        e.preventDefault()
        const n=visible.indexOf(Number(track.querySelector('[aria-current]').dataset.val))
        const to=e.key==='Home'?0:e.key==='End'?visible.length-1:n+(['ArrowRight','ArrowUp'].includes(e.key)?1:-1)
        if(visible[to]!=null) select(visible[to],'key')
      }
    }
  }
  showCue(steps,index)
}
