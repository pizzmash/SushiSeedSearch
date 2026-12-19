import {active,fish,fishNames,num} from './ui.js'

export const wideLimits = {retries:500,plates:30}
export const presets = [[11,6],[100,20],[500,30]]
const scopes = {none:'指定なし',game:'試合全体',start:'初期4皿'}
const delays = ['0.15','0.30','0.45']

export function filletControls(q) {
  return `<div class="line cut-controls">
    <div class="line"><b>切り身の少なさ</b>
      <div class="nav-tabs" role="group" aria-label="切り身の少なさ">
        ${Object.entries(scopes).map(([key,label])=>`<button type="button" class="row" data-act="scope"
          data-val="${key}" ${active(key===q.scope)}>${label}</button>`).join('')}
      </div>
    </div>
    <div class="line"><span class="sub">上限を設定</span>
      <div class="nav-tabs" role="group" aria-label="再挑戦と合計皿の上限">
        ${presets.map(([n,p],i)=>`<button class="row" type="button" data-act="preset" data-val="${i}"
          ${active(q.retries===n&&q.plates===p)}>${n}回・${p}皿</button>`).join('')}
      </div>
    </div>
  </div>`
}

function totals([total,maguro,salmon,squid]) {
  const count=maguro+salmon+squid
  return {total,count,fish:[maguro,salmon,squid],ratio:count/total}
}

const cache = new WeakMap()
export function demand(row) {
  if(!cache.has(row)) {
    const first=[12,0,0,0]
    for(const v of row.orders) if(v==='0'||v==='1'||v==='2') first[1+Number(v)]++
    const runs=row.demand.map(totals)
    // If the peaks tie, show the reference pace when possible.
    const worst=runs.reduce((a,b)=>b.ratio>a.ratio?b:a,runs[1])
    const pooled=runs.reduce((s,x)=>s+x.count,0)/runs.reduce((s,x)=>s+x.total,0)
    cache.set(row,{initial:totals(first),runs,worst,pooled})
  }
  return cache.get(row)
}

export function compareCuts(a,b,scope) {
  if(scope==='none') return 0
  const x=demand(a), y=demand(b)
  return (scope==='start'?x.initial.count-y.initial.count:0)||
    x.worst.ratio-y.worst.ratio||x.pooled-y.pooled
}

export function shortDemand(row) {
  const x=demand(row)
  return '切り身 '+num(100*x.worst.ratio)+'%　初期 '+x.initial.count+'貫'
}

export function cutValue(row,scope) {
  const {initial,worst}=demand(row)
  return scope==='start'?initial.count:worst.ratio
}

export function cutContext(rows,scope) {
  const key=scope==='start'?'初期4皿':'試合全体'
  const format=v=>scope==='start'?num(v)+'貫':num(v*100)+'%'
  let sum=0, min=Infinity
  for(const row of rows) {
    const v=cutValue(row,scope)
    sum+=v
    min=Math.min(v,min)
  }
  return {min, label:key+'の比較　全'+num(rows.length)+'局面の平均 '+format(sum/rows.length)+'　最少 '+format(min)}
}

export function filletSummary(row,scope) {
  const {initial,worst,runs}=demand(row)
  const line=(key,label,data)=>`<tr class="${key===scope?'priority':''}"><th scope="row">${label}</th>
    ${data.fish.map(n=>`<td>${n}貫</td>`).join('')}
    <td>${data.count} / ${data.total}貫</td><td><b>${num(100*data.ratio)}%</b></td></tr>`
  return `<div class="cut-summary">
      <table aria-label="切り身が必要な注文"><thead><tr>
        <th scope="col">切り身<small>の注文</small></th>
        ${fishNames.slice(0,3).map((name,i)=>`<th scope="col"><span>${fish(i)}${name}</span></th>`).join('')}
        <th scope="col">3種計<small> / 全注文</small></th><th scope="col">割合</th>
      </tr></thead><tbody>
        ${line('game','試合全体',worst)}${line('start','初期4皿',initial)}
      </tbody></table>
      <p>試合全体は3ペースのうち切り身の割合が最も高い場合（＋${delays[runs.indexOf(worst)]}秒）。時間切れ時の未提供分も含みます。</p>
    </div>`
}

export function paceResults(row) {
  const {runs}=demand(row)
  return `<table class="pace-table" aria-label="ペース別の試算"><thead><tr>
    <th scope="col">判断時間</th><th scope="col">得点</th><th scope="col">仕込みなし</th>
    <th scope="col">切り身<small> / 全注文</small></th><th scope="col">割合</th>
    </tr></thead><tbody>${row.paces.map((points,i)=>`<tr>
      <th scope="row">＋${delays[i]}秒</th><td><b>${num(points)}点</b></td>
      <td>${row.opening[i]}貫<span>（初期${row.opening_initial[i]}＋追加${row.opening[i]-row.opening_initial[i]}）</span></td>
      <td>${runs[i].count} / ${runs[i].total}貫</td><td>${num(100*runs[i].ratio)}%</td>
    </tr>`).join('')}</tbody></table>`
}
