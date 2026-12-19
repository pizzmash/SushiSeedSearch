import {button, icon, smallButton, disabled, active, tick, note, num, board, pieces, fish, fishNames} from './ui.js'
import {preparation, outline, routeFold, openingCount, openingSummary} from './guide.js'

import {wideLimits, presets, filletControls, compareCuts, shortDemand,
        cutValue, cutContext, filletSummary, paceResults} from './fillets.js'

const fields={
  retries:['再挑戦の上限','回',0,30], plates:['合計皿の上限','皿',0,10],
  load:['再挑戦1回','秒',0,600], limit:['準備時間','秒',0,9999], goal:['目標点','点',0,99999]
}

function limits(q,k) {
  const [label,unit,min,max]=fields[k]
  return [label,unit,min,q.visible&&wideLimits[k]||max]
}

function number(s,k,stepper=false) {
  const [label,unit,min,max]=limits(s.settings,k)
  const field=`<input type="number" inputmode="numeric" min="${min}" max="${max}" step="1"
    value="${s.settings[k]??''}" data-field="${k}" id="field-${k}" aria-label="${label}（${unit}）">`
  if(!stepper) return `<label class="line">${label} ${field} ${unit}</label>`
  return `<div class="limit"><label for="field-${k}">${label}</label>
    <div class="counter">${smallButton('decrement',label+'を減らす','minus',k)}
      ${field}<span>${unit}</span>${smallButton('increment',label+'を増やす','plus',k)}</div></div>`
}

function checkbox(s,k,label) {
  return `<label class="check"><input type="checkbox" data-field="${k}" ${tick(s.settings[k])}>${label}</label>`
}

function constraints(s) {
  return `<div class="limits">
    ${number(s,'retries',true)}${number(s,'plates',true)}
    ${button('search',s.search?'この条件で再探索':'探索する','search','primary')}</div>`
}

function ranking(s) {
  const score=s.settings.mean?'平均点':'最低点'
  const rules=[]
  if(s.search.visible) {
    if(s.settings.riceFirst) rules.push('仕込みなしの貫数')
    if(s.settings.scope==='start') rules.push('初期の切り身数')
    if(s.settings.scope!=='none') rules.push('切り身の割合')
  }
  return rules.length?[...rules,score].join(' → '):score+'優先'
}

function ordered(s) {
  const r=s.search, q=s.settings, first=r.visible&&q.riceFirst
  const scope=r.visible?q.scope:'none'
  if(!first&&!q.mean&&scope==='none') return r.rows
  // Keep the server's score/cost order for ties. Repainting or opening a
  // page must not repeatedly sort tens of thousands of simulated games.
  const key=[first,scope,q.mean].join('/')
  if(r.rankingKey!==key) {
    r.sorted=[...r.rows].sort((a,b)=>(first?openingCount(b)-openingCount(a):0)||
      compareCuts(a,b,scope)||(q.mean?b.verified-a.verified||b.mean-a.mean:0))
    r.rankingKey=key
  }
  return r.sorted
}

function duration(row,s) {
  return row.prep+s.settings.load*row.retries
}
const range=r=>r.low===r.high?num(r.low)+'点':num(r.low)+'〜'+num(r.high)+'点'
const mean=r=>r.mean===null?'未確認':r.mean.toLocaleString('ja-JP',{maximumFractionDigits:2})+'点'
function progress(s) {
  const p=s.progress
  const status=p.visible?'採点済み '+num(p.done)+'局面　14貫達成 '+num(p.full_openings)+'局面':
    p.best?'現在の候補　基準 '+num(p.best.points)+' 点':'最初の局面を採点中…'
  return `<section>
    <div class="intro"><div><h1>${p.screening?'先に調べる局面を選んでいます':'届く局面を調べています'}</h1>
      <p>ゲームはポーズしたままお待ちください。</p></div></div>
    <div class="scan"><div class="line"><strong>${p.visible?'再挑戦 '+p.depth+' / '+p.retries+' 回まで探索':'採点済み　'+num(p.done)+' / '+num(p.count)+' 局面'}</strong>
    <span class="grow"></span><span class="sub">${num(p.seconds)}秒経過</span></div>
    <progress aria-label="採点の進み具合" max="${p.visible?p.retries||1:p.count}" value="${p.visible?p.depth:p.done}"></progress>
    <div class="line"><div class="grow">${status}</div>
    ${button('stop',s.stop?'集計しています…':'ここまでで選ぶ','','secondary','',disabled(!p.done||s.stop))}</div></div>
    ${note('途中で選んだ場合は、すでに採点した局面だけで比較します。')}
    </section>`
}

function options(s) {
  return `<details class="fold" data-fold="settings"><summary>${icon('tune')}探索の設定${icon('down',16)}</summary>
    <div class="stack inset">
      ${checkbox(s,'avoid','調整中のシャリ補充を避ける（1試合4皿まで）')}
      <p>補充の設定を変えたら再探索してください。再挑戦の上限には、本番に入る最後の1回を含みます。</p>
      ${checkbox(s,'mean','最低点より平均点を優先する')}
      ${number(s,'load')}<p>選び方と時間の設定は、採点済みの局面にも反映できます。</p></div></details>`
}

function tradeoff(a,b,byMean,riceFirst,scope) {
  if(!a||!b||a.scene===b.scene) return ''
  if(riceFirst&&openingCount(b)>openingCount(a))
    return '仕込みなし '+openingCount(a)+' → '+openingCount(b)+'貫　最低点 '+num(a.low)+' → '+num(b.low)+'点'
  if(scope!=='none'&&compareCuts(b,a,scope)<0)
    return shortDemand(a)+' → '+shortDemand(b)
  const labels={verified:'検算成功数',mean:'平均点',low:'最低点',points:'基準点'}
  const keys=['verified',...(byMean?['mean','low']:['low','mean']),'points']
    .filter(k=>a[k]!=null&&b[k]!=null)
  const up=keys.find(k=>b[k]>a[k]),down=keys.find(k=>b[k]<a[k])
  if(!up||!down) return ''
  const diff=k=>labels[k]+' '+num(a[k])+' → '+num(b[k])
  return diff(up)+' を優先　'+diff(down)
}

function analysis(row) {
  return `<details class="fold" data-fold="score"><summary>${icon('trophy')}得点の内訳と提供順の再探索${icon('down',16)}</summary>
    <div class="stack inset">
      <div class="line"><strong>得点幅　${range(row)}</strong><span>平均 ${mean(row)}</span>
      <span class="sub">検算成功 ${row.verified} / 160 通り</span></div>
      <div class="line bins">${row.score_counts.map(([score,count])=>`<span>${num(score)}点 × ${count}</span>`).join('')}
      ${row.verified===160?'':'<span>操作不成立 × '+(160-row.verified)+'</span>'}</div>
      <p>開始時刻を変えて同じ操作を試した結果です。基準点は別に計算しています。実際の得点は操作の速さや補充の順番で変わります。</p>
      <div class="line"><p class="grow">選んだ局面だけ、さらに多くの提供順を試します。調整手順は変わりません。</p>
      ${button('refine',row.refined?'再探索済み':'提供順を再探索','refresh','slim','',disabled(row.refined))}</div>
    </div></details>`
}

function strategy(s) {
  const visible=!!s.settings.visible, r=s.search
  let hint='見える注文だけで3通りのペースを試します。'
  if(visible&&r) {
    hint=r.full_openings?'3ペースすべてで14貫達成　'+num(r.full_openings)+'局面':
      '3ペースでの14貫達成なし　最長'+r.rows.reduce((best,row)=>Math.max(best,openingCount(row)),0)+'貫'
  }
  return `<div class="line strategy">
    <div class="nav-tabs" role="group" aria-label="本番の遊び方">
      <button class="row" type="button" data-act="strategy" data-val="plan" ${active(!visible)}>Foresight</button>
      <button class="row" type="button" data-act="strategy" data-val="visible" ${active(visible)}>暗記なし</button>
    </div>
    ${visible?checkbox(s,'riceFirst','最初のシャリ14貫は仕込みなしを優先'):''}
    <p class="grow">${visible?hint:'先の注文を読んで、提供順を細かく決めます。'}</p>
  </div>${visible?filletControls(s.settings):''}`
}

function visibleSummary(row) {
  const stock=[5,6,3,4].map(f=>[f,pieces(row.orders).filter(d=>Number(d)===f).length])
    .filter(([,n])=>n).sort((a,b)=>b[1]-a[1]||a[0]-b[0])
  return `<div class="visible-summary">
    <div class="line"><b>初期注文で切らずに出せるネタ</b>
      ${stock.map(([f,n])=>`<span>${fish(f)}${fishNames[f]} ${n}貫</span>`).join('')||'なし'}</div>
    <p>同じネタを続けて出す。迷ったら残り1貫の皿、次に注文の多いネタを優先。シャリか出せるネタがなくなったらまとめ切り。</p>
    <details class="fold"><summary>ペース別の試算を見る${icon('down',16)}</summary>
      <div class="stack inset">${paceResults(row)}<p>仕込みなしの貫数は、最初にまな板に入るまでに出せた数です（上限14貫）。14貫優先では3ペースのうち最も少ない貫数で比較します。1貫の提供とまな板への移動ごとに判断時間を加えます。予習は＋0.30秒の一例です。実際の操作速度やミスは人によって異なります。</p></div>
    </details></div>`
}

function shortcuts(s,rows,row) {
  const scope=s.settings.scope, r=s.search
  if(!r.visible||scope==='none') return ''
  if(!r[scope+'Context']) r[scope+'Context']=cutContext(rows,scope)
  const {label,min}=r[scope+'Context']
  const other=rows.find(x=>duration(x,s)<=300)
  const quick=other&&duration(rows[0],s)>300&&row.scene!==other.scene?
    button('pick','5分以内なら　'+shortDemand(other),'clock','slim',other.scene):''
  const top=row.scene===rows[0].scene?'':button('pick','おすすめに戻る','','slim',rows[0].scene)
  const all=s.settings.riceFirst&&cutValue(rows[0],scope)>min?
    button('unrestrict','14貫優先を外して最少を見る','','slim'):''
  return `<div class="line alternatives"><span class="sub grow">${label}</span>${quick}${top}${all}</div>`
}

function summary(s,rows) {
  const r=s.search, row=rows.find(x=>x.scene===s.pick)||rows[0]
  const gain=r.initial?row.points-r.initial.points:null
  const compare=gain===null?'':`<span class="sub">今の試合 ${num(r.initial.points)}点</span>
    ${gain?`<span class="${gain>0?'positive':'sub'}">${gain>0?'+':''}${num(gain)}点</span>`:''}`
  return `<section class="recommendation">
    <div class="line"><h2>${row.scene===rows[0].scene?'おすすめの局面':'選んだ局面'}</h2>
      <span class="sub">上限 ${r.retries}回・${r.plates}皿　${num(r.done)}局面を採点${r.complete?'':'（途中）'}</span>
      <span class="grow"></span><span class="sub">${ranking(s)}</span></div>
    <div class="score-panel">
      <div class="score-numbers"><div class="line"><span class="sub">${r.visible?'＋0.30秒の試算':'基準'}</span>
        <strong>${num(row.points)}<small> 点</small></strong>${compare}</div>
        <p>得点幅 ${range(row)}　・　平均 ${row.mean==null?'未確認':num(Math.round(row.mean))+'点'}</p></div>
      <div class="plan-path"><div class="line"><b>調整 ${row.paid}皿</b><span>再挑戦 ${row.retries}回</span>
        <span class="line">${icon('clock',17)}<span data-duration="${row.scene}">約${preparation(row,s.settings.load)}</span></span></div>
        <p>${outline(row.steps)}</p></div></div>
    ${shortcuts(s,rows,row)}
    ${r.visible&&s.settings.scope!=='none'?filletSummary(row,s.settings.scope):''}
    <div class="line"><h2>本番の初期注文</h2><span class="sub">第${row.game}試合</span></div>
    ${r.visible?openingSummary(row):''}
    ${board(row.orders,{showReady:r.visible})}
    <div class="line action-row">${button('show-list','ほかの局面と比較','list','plain slim')}
      <span class="grow"></span>${button('preview-plan',r.visible?'一例を予習':'手順を予習','book')}
      ${button('follow',row.steps.length?'この手順で案内':'このまま本番へ','route','primary')}</div>
    ${r.visible?visibleSummary(row):row.verified<160?note('検算で同じ操作が成立しない開始時刻がありました。得点の内訳を確認してください。','warn'):''}
  </section>${routeFold(row)}${r.visible?'':analysis(row)}`
}

const pageSize=12
function list(s,rows) {
  const r=s.search, budget=s.list==='budget'
  const groups=budget?r.budgets.map(b=>({row:rows.find(x=>x.paid<=b.limit),budget:b})):
    rows.map(row=>({row}))
  const last=Math.max(0,Math.ceil(groups.length/pageSize)-1)
  const best=rows.reduce((a,b)=>b.points>a.points?b:a)
  const idle=rows.find(x=>!x.paid)
  const jump=(label,row)=>button('pick',label,'','slim',row?.scene,disabled(!row))
  return `<details class="fold" data-fold="list" id="compare">
    <summary>${icon('list')}ほかの局面と比較${icon('down',16)}</summary>
    <div class="stack">
      <div class="line">${jump('おすすめ',rows[0])}${jump('今の試合',r.initial)}
      ${jump('調整0皿',idle)}${jump('最高基準点',best)}</div>
      <div class="line">${checkbox(s,'mean','平均点優先')}
        <span class="grow"></span><div class="nav-tabs">
        <button type="button" class="row" data-act="list" data-val="budget" ${active(budget)}>皿数別</button>
        <button type="button" class="row" data-act="list" data-val="all" ${active(!budget)}>全局面</button>
      </div></div>
      <p>${budget?'各上限まででいちばん良い案です。上限まで作り切る必要はありません。':'行を選ぶと本番の初期注文と調整手順を確認できます。'}</p>
      <div class="comparison">${groups.slice(s.page*pageSize,(s.page+1)*pageSize).map(({row,budget:b},i)=>{
        const n=s.page*pageSize+i
        const label=b?'上限 '+b.limit+'皿':(n+1)+'位'
        if(!row) return `<div class="row sub">${label}　採点済みの局面なし</div>`
        const why=b?tradeoff(groups[n-1]?.row,row,s.settings.mean,r.visible&&s.settings.riceFirst,r.visible?s.settings.scope:'none'):''
        return `<button type="button" class="row plan-option" data-act="pick" data-val="${row.scene}"
          ${active(row.scene===s.pick&&(!b||n===groups.findIndex(g=>g.row?.scene===s.pick)))}>
          <span>${label}</span><b>${num(row.points)}点</b><span>${row.paid}皿・${row.retries}回</span>
          <span data-duration="${row.scene}">約${preparation(row,s.settings.load)}</span><small>${r.visible?'仕込みなし '+openingCount(row)+'貫　':''}最低 ${num(row.low)}点　平均 ${mean(row)}</small>
          ${r.visible&&s.settings.scope!=='none'?'<small class="tradeoff">'+shortDemand(row)+'</small>':''}
          ${why?'<small class="tradeoff">'+why+'</small>':''}</button>`
      }).join('')}</div>
      ${last?`<div class="line end">${smallButton('page','前のページ','left',-1,disabled(!s.page))}
         ${s.page+1} / ${last+1}${smallButton('page','次のページ','right',1,disabled(s.page===last))}</div>`:''}
      <div class="line filters">${number(s,'limit')}${button('fastest-score','時間内で選ぶ','','slim')}
      ${number(s,'goal')}${button('fastest-time','目標点で最短','','slim')}</div>
      <p>所要時間は再挑戦1回を<span data-load>${s.settings.load}</span>秒とした目安です。「目標点で最短」は${r.visible?'3通りのペース':'基準と160通りの検算'}すべてで目標に届いた案から選びます。</p>
    </div></details>`
}

export function plannerView(s) {
  if(s.progress) return progress(s)
  const a=s.snapshot
  const top=`<div class="intro"><div><h1>高得点を狙える局面を探す</h1>
    ${s.search?'':`<p>${a.fresh?'いまの試合から何回まで再挑戦し、合計何皿まで作れますか？':'試合の途中なので、最初に何も作らず再挑戦します。'}</p>`}
    </div></div>${strategy(s)}${constraints(s)}`
  if(!s.search) return top+`<p>${s.settings.visible?
    'マグロ・サーモン・イカの合計を比較します。試合全体は追加注文を含む割合、初期4皿は12貫中の貫数が少ない順です。14貫優先のチェックを外すと、すべての局面から最少を探せます。':
    '上限の範囲で、作る皿数と再挑戦するタイミングを自動で選びます。ゲームはポーズしたままにしてください。'}</p>
    ${s.sample&&!s.settings.visible?note('見本では再挑戦1回、合計2皿で探すと、8,580点の手順を試せます。'):''}
    <div class="line"><h2>現在の注文</h2><span class="sub">第${a.round}試合</span></div>
    ${board(a.plates)}${options(s)}`
  const rows=ordered(s)
  return top+summary(s,rows)+list(s,rows)+options(s)
}

function inputError(app,k) {
  const {settings}=app.s, [name,unit,min,max]=limits(settings,k)
  const n=settings[k]
  if(!Number.isInteger(n)||n<min||n>max) {
    app.toast(name+'は'+min+'〜'+max+unit+'の整数で入力してください。')
    document.getElementById('field-'+k)?.focus()
    return true
  }
  return false
}

export function settingChanged(app,input,final) {
  const {s}=app,k=input.dataset.field
  if(input.type==='checkbox') {
    if(!final) return
    s.settings[k]=input.checked
    if(k==='mean'||k==='riceFirst') return recommend(app)
    app.paint()
    return
  }
  const valid=!!input.value&&input.validity.valid
  input.setAttribute('aria-invalid',String(!valid))
  if(k==='load') {
    if(!valid) {
      if(final) {
        app.toast('再挑戦1回は0〜600秒の整数で入力してください。前の値を使います。')
        input.value=s.settings.load
        input.removeAttribute('aria-invalid')
      }
      return
    }
    s.settings.load=input.valueAsNumber
    // Leave the editor in place so an input's blur never eats the next click.
    if(s.search) {
      const rows=new Map(s.search.rows.map(row=>[String(row.scene),row]))
      for (const el of document.querySelectorAll('[data-duration]'))
        el.textContent='約'+preparation(rows.get(el.dataset.duration),s.settings.load)
      for (const el of document.querySelectorAll('[data-load]')) el.textContent=s.settings.load
      const choices=document.querySelector('.alternatives')
      if(choices) choices.outerHTML=shortcuts(s,ordered(s),rows.get(String(s.pick)))
    }
    return
  }
  s.settings[k]=Number.isFinite(input.valueAsNumber)?input.valueAsNumber:null
  if(k==='retries'||k==='plates') {
    for(const el of document.querySelectorAll('[data-act="preset"]')) {
      const [r,p]=presets[Number(el.dataset.val)]
      if(s.settings.retries===r&&s.settings.plates===p) el.setAttribute('aria-current','true')
      else el.removeAttribute('aria-current')
    }
  }
}

function search(app) {
  const {s}=app,{retries,plates,avoid}=s.settings
  if(s.busy||['retries','plates','load'].some(k=>inputError(app,k))) return
  // run() paints immediately. Don't show the old result under new limits.
  s.search=s.pick=s.review=null
  s.stop=false
  return app.run('上限の範囲で到達できる局面を探しています…',async()=>{
    let res=await app.request('search',{retries,plates,avoid_refill:avoid,visible:!!s.settings.visible})
    while(res.progress) {
      s.progress=res.progress
      app.paint()
      res=await app.request(s.stop?'stop':'more')
    }
    s.search=res.search
    s.page=0
    const best=ordered(s)[0]
    try {
      await fetchRoute(app,best)
      s.pick=best.scene
    } catch(err) {
      s.search=null
      throw err
    }
  })
}

// For large searches the list contains only the comparison fields. Fetch
// and verify the selected route instead of shipping millions of retry steps.
async function fetchRoute(app,row) {
  if(!row.steps) Object.assign(row,(await app.request('details',{scene:row.scene})).details)
}

function recommend(app) {
  const {s}=app
  if(!s.search) return app.paint()
  s.page=0
  return select(app,ordered(s)[0],false)
}

function select(app,row,top=true) {
  if(!row) return app.toast('この条件に合う採点済みの局面はありません。')
  const pick=()=>{
    app.s.pick=row.scene
    app.s.review=null
    if(!top) document.getElementById('announcer').textContent=ranking(app.s)+'でおすすめを選びました。'
  }
  if(!row.steps) return app.run('調整手順と本番の注文を照合しています…',async()=>{
    await fetchRoute(app,row)
    pick()
  },{top})
  pick()
  app.paint({top})
}
export function plannerAction(app,act,val) {
  const {s}=app, q=s.settings
  s.error=''
  switch(act) {
    case 'strategy':
      if(!!q.visible===(val==='visible')) return
      q.visible=val==='visible'
      if(!q.visible&&(q.retries>fields.retries[3]||q.plates>fields.plates[3])) {
        s.wideRange=[q.retries,q.plates]
        q.retries=Math.min(q.retries,fields.retries[3])
        q.plates=Math.min(q.plates,fields.plates[3])
        app.toast('Foresightは再挑戦30回・合計10皿までです。')
      } else if(q.visible&&s.wideRange) {
        const [retries,plates]=s.wideRange
        Object.assign(q,{retries,plates})
        s.wideRange=null
      }
      s.search=s.pick=s.review=null
      s.page=0
      app.paint()
      return
    case 'unrestrict':
      q.riceFirst=false
      return recommend(app)
    case 'scope':
      if(q.scope===val) return
      q.scope=val
      return recommend(app)
    case 'preset': {
      const [retries,plates]=presets[Number(val)]
      Object.assign(q,{retries,plates})
      app.paint()
      if(s.search) app.toast('上限を変更しました。「この条件で再探索」で反映します。')
      return
    }
    case 'increment':
    case 'decrement': {
      const [,,min,max]=limits(q,val)
      q[val]=Math.max(min,Math.min(max,Math.round(q[val]||0)+(act==='increment'?1:-1)))
      app.paint()
      return
    }
    case 'search': return search(app)
    case 'stop': s.stop=true; app.paint(); return
    case 'show-list': {
      const list=document.getElementById('compare')
      list.open=true
      list.scrollIntoView({block:'start'})
      list.querySelector('summary').focus({preventScroll:true})
      return
    }
    case 'list': s.list=val; s.page=0; app.paint(); return
    case 'page': s.page+=Number(val); app.paint(); return
    case 'pick': return select(app,s.search.rows.find(x=>x.scene===Number(val)))
    case 'fastest-score':
      if(!inputError(app,'limit')&&!inputError(app,'load')) return select(app,ordered(s).find(r=>duration(r,s)<=q.limit))
      return
    case 'fastest-time':
      if(!inputError(app,'goal')&&!inputError(app,'load'))
        return select(app,ordered(s).filter(r=>r.verified===(s.search.visible?3:160)&&r.low>=q.goal)
          .sort((a,b)=>duration(a,s)-duration(b,s)||a.paid-b.paid)[0])
      return
    case 'refine':
      return app.run('この局面で提供順を再探索しています…',async()=>{
        s.search=(await app.request('refine',{scene:s.pick})).search
        s.review=null
      })
    case 'preview-plan': return app.preview('preview_plan',{scene:s.pick})
    case 'follow': return app.observe('follow',{scene:s.pick})
  }
}
