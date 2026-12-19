// Presentation helpers. Codes are used only on the wire and in element data.
export const fishNames = ['マグロ','サーモン','イカ','ウニ','イクラ','エビ','イワシ']
export const esc = text => String(text ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c])
export const num = n => Number(n).toLocaleString('ja-JP', {maximumFractionDigits: 1})
export const pieces = text => String(text ?? '').replace(/\s/g,'').split('')
export const names = (text, glue='・') => pieces(text).map(v => fishNames[v]).join(glue)
export const plates = orders => Array.isArray(orders) ? orders : orders.split(' ')
export const noCut = plate => /^[3-6]{3}$/.test(plate)
export const plateNames = orders => plates(orders).map((p,i)=>'皿'+(i+1)+' '+names(p)).join('　／　')

const paths = {
  grid:'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16',
  up:'M6 15l6-6 6 6',
  nori:'M6 4h13v16H6zM3 7v13h1M9 8h.5M14 7h.5M10 13h.5M15 11h.5M15 17h.5M9 16h.5',
  timeline:'M2 12h4m4 0h4m4 0h4M6 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 10V5m8 9v5',
  image: 'M4 4h16v16H4zM4 17l5-5 4 4 3-3 4 4M14 9a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
  orders: 'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3m-8 0H5q-2 0-2-2v-3M3 12h18M8 8h8M8 16h8',
  tune: 'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9 M6 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  route:'M7 6h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10M14 15l3 3-3 3M3 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  play:'M7 4l13 8L7 20z',
  sample:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M10 8.5l5.5 3.5-5.5 3.5z',
  redo: 'M3 6v5h5m-5 0a9 9 0 1 1 2.5 7.5',
  undo: 'M9 5l-6 6 6 6M3 11h12q6 0 6 6v2',
  back: 'M20 12H4m7-7-7 7 7 7',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  down:'M6 9l6 6 6-6',
  left:'M15 5l-7 7 7 7',
  right:'M9 5l7 7-7 7',
  check:'M4 12l5 5L20 6',
  close:'M6 6l12 12M18 6 6 18',
  info:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 11v5M12 7.6v.1',
  help:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M9.5 9a2.6 2.5 0 1 1 4 2.2Q12 12 12 13.5M12 16.6v.1',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 14h12l1-14M10 10v6m4-6v6',
  delete:'M3 12l6-8h12v16H9zM12 9l6 6m0-6-6 6',
  copy:'M9 8h11v13H9zM5 16H4V3h11v1',
  plus:'M5 12h14M12 5v14',
  minus:'M5 12h14',
  clock:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 6v6l4 2',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
  edit:'M4 16l12-12 4 4L8 20l-5 1zM14 6l4 4',
  rice:'M3 11q1 8 9 8t9-8H3M5 11q-1-4 3-4 1-5 6-2 5-1 5 6M9 21h6',
  done:'M9 12l2 2 5-5M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0',
  hash:'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17',
  trophy:'M6 4h12v5q0 6-6 7-6-1-6-7V4M6 6H2q0 7 5 7m11-7h4q0 7-5 7M12 16v4m-4 1h8',
  volume:'M2 9h4l5-4v14l-5-4H2zM15 9q3 3 0 6M18 6q6 6 0 12',
  refresh:'M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5m-4 5a8 8 0 0 0 14 4l3-3m0 5v-5h-5',
  search:'M17 17l4 4M3 10.5a7.5 7.5 0 1 0 15 0 7.5 7.5 0 1 0-15 0',
  pin:'M9 3h6M9 3v6l-4 5h14l-4-5V3M12 14v7',
}
export function icon(name,size=20) {
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" class="svg" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
}
export function button(act,label,symbol='',cls='',arg='',attrs='') {
  return '<button type="button" class="btn '+cls+'" data-act="'+act+'" data-val="'+esc(arg)+'" '+attrs+'>'
    +(symbol ? icon(symbol,18) : '')+esc(label)+'</button>'
}
export function smallButton(act,label,symbol,arg='',attrs='') {
  return button(act,'',symbol,'square plain',arg,'aria-label="'+esc(label)+'" title="'+esc(label)+'" '+attrs)
}
export const disabled = value => value ? 'disabled' : ''
export const active = value => value ? 'aria-current="true"' : ''
export const tick = value => value ? 'checked' : ''
export const note = (text,kind='') => '<div class="notice '+kind+'">'+icon(kind==='good'?'done':'info',18)+'<span>'+esc(text)+'</span></div>'

const sprites=['maguro','salmon','ika','uni','ikura','ebi','iwashi']
export function fish(code) {
  const name=sprites[code]
  return name ? '<img class="sushi" alt="" draggable="false" src="icons/'+name+'.png">' : ''
}

export function bites(code,cls='',withNames=false) {
  return '<span class="bites '+cls+'" role="img" title="'+esc(names(code))+'" aria-label="'+esc(names(code))+'">'+
    pieces(code).map(k=>'<span class="morsel">'+fish(k)+(withNames?'<small>'+fishNames[k]+'</small>':'')+'</span>').join('')+'</span>'
}
export function strip(orders,cls='') {
  return '<span class="strip '+cls+'">'+plates(orders).map(p=>bites(p)).join('')+'</span>'
}

export function board(orders,options={}) {
  const {slot,marked,filled=[],kind}=options
  return '<div class="board">'+plates(orders).map((p,i)=>{
    const mask=filled[i]||0, blank=p==='---', on=i===slot
    const arrived=options.during?.some(ev=>ev.kind==='order'&&ev.slot===i)
    const ready=options.showReady&&noCut(p)
    const state=ready?'仕込み不要':blank?'注文待ち':arrived?'途中で入替':mask===7?'完成':on&&kind==='order'?'新しい注文':on?'ここ':''
    const parts=blank ? '<span class="blank">次の注文を待つ</span>' : pieces(p).map((code,j)=>{
      const just=on&&j===marked, done=Boolean(mask & (1<<j))
      const status=just?'今回':done?'提供済み':''
      return '<span class="piece '+(just?'just':done?'given':'')+'" aria-label="'+fishNames[code]+' '+status+'">'+
        '<span class="food">'+fish(code)+(done?'<span class="mark">'+icon('check',12)+'</span>':'')+'</span><small>'+fishNames[code]+'</small></span>'
    }).join('')
    return '<section class="dish '+(on?'here':arrived?'arrived':'')+'"><div class="dish-label">皿 '+(i+1)+'<span'+(ready?' class="ready"':'')+'>'+state+'</span></div><div class="servings">'+parts+'</div></section>'
  }).join('')+'</div>'
}

export function cutNotes(row) {
  return `<span class="cut-notes">${row.during.map(note=>{
    const label=note.kind==='order'?'皿'+(note.slot+1)+'<span class="cut-suffix">に新しい注文</span>':
      (note.resource===7?'シャリ':note.resource===8?'海苔':fishNames[note.resource])+'補充'
    return `<span class="cut-note"><b>${note.after}枚目のあと</b><small>${note.at.toFixed(1)}秒</small>
      <span>${label}</span>${note.replacement?bites(note.replacement):''}</span>`
  }).join('')}</span>`
}
