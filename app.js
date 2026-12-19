const el = id => document.getElementById(id)
const paths = {
  shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z M8 12l3 3 5-6',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
  ticket:'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4Z M15 6v2m0 3v2m0 3v2',
  trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  spark:'M10 4Q10 13 2 14Q10 14 10 22Q11 14 18 14Q10 13 10 4Z M19 2v7m-3.5-3.5h7',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
  check:'M4 12l5 5L20 6', cross:'M6 6l12 12M18 6 6 18',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6'
}
document.querySelectorAll('[data-icon]').forEach(node => {
  node.insertAdjacentHTML('afterbegin', '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[node.dataset.icon]+'"/></svg>')
})
const raw = el('raw')
const choices = [...el('approval').children]
let result = null
function record(event) {
  result.audit.push({time:new Date().toISOString(), event})
}
function renderReview() {
  choices.forEach(button => {
    button.disabled = !result
    button.setAttribute('aria-pressed', String(button.textContent === result?.approval))
  })
  el('plain').disabled = el('download').disabled = !result
  el('log').replaceChildren()
  for (const entry of result?.audit || []) {
    const row = document.createElement('li')
    const time = document.createElement('time')
    time.textContent = new Date(entry.time).toLocaleTimeString('en-GB')
    row.append(time, entry.event)
    el('log').append(row)
  }
  el('log').scrollTop = el('log').scrollHeight
}
function showHits(target, hits, scope) {
  const box = el(target)
  const heading = document.createElement('b')
  heading.textContent = 'PII Category Checklist'
  const caption = document.createElement('span')
  caption.textContent = scope + ' · Hits'
  box.replaceChildren(heading, caption)
  for (const [key,label] of Object.entries(Triage.categories)) {
    const item = document.createElement('div')
    const total = document.createElement('strong')
    total.textContent = hits[key]
    item.append('✓ '+label,total)
    box.append(item)
  }
  const note = document.createElement('span')
  note.textContent = 'All checks enabled. Postal codes require address, billing or postal context.'
  box.append(note)
}
function reset() {
  showHits('ticketHits',Triage.emptyHits(),'Ticket')
  result = null
  el('ticketWrap').hidden=true
  el('counter').textContent = raw.value.length.toLocaleString('en-US') + ' characters'
  el('error').textContent = ''
  el('masked').textContent = 'Masked text will appear here.'
  el('total').textContent = ''
  el('level').textContent = '—'
  el('level').className = ''
  for (const button of el('samples').children)
    button.setAttribute('aria-pressed', String(Triage.samples[button.textContent] === raw.value))
  renderReview()
}
function run() {
  reset()
  try {
    result = {...Triage.process(raw.value), mode:'textarea', approval:'Pending', audit:[]}
  } catch {
    el('error').textContent = 'Enter text to redact.'
    return
  }
  const {count, severity, masked} = result
  el('masked').replaceChildren()
  for (const part of masked.split(/(\[(?:EMAIL|PHONE|TOKEN|NUMBER|ZIP|NAME|AGE|GENDER|ADDRESS|CREDENTIAL)\])/)) {
    if (/^\[(EMAIL|PHONE|TOKEN|NUMBER|ZIP|NAME|AGE|GENDER|ADDRESS|CREDENTIAL)\]$/.test(part)) {
      const mark = document.createElement('mark')
      mark.textContent = part
      el('masked').append(mark)
    } else el('masked').append(part)
  }
  showHits('ticketHits', result.hits, 'Ticket')
  el('total').textContent = count + ' redacted'
  el('level').className = severity
  el('level').textContent = severity + ' · ' + ({P1:'Critical',P2:'High',P3:'Normal'})[severity]
  checkWrap(el('masked'),el('ticketWrap'))
  record('Mode: textarea')
  record(count + ' sensitive ' + (count === 1 ? 'item' : 'items') + ' masked')
  record('Severity assigned to ' + severity)
  record('Pending human approval')
  record(Object.entries(result.hits).map(([key,n])=>key+': '+n).join(' · '))
  renderReview()
}
for (const [name, text] of Object.entries(Triage.samples)) {
  const button = document.createElement('button')
  button.textContent = name
  button.onclick = () => { raw.value = text; reset() }
  el('samples').append(button)
}
choices.forEach(button => button.onclick = () => {
  if (!result || result.approval === button.textContent) return
  result.approval = button.textContent
  record('Human review changed to ' + result.approval)
  renderReview()
})
raw.oninput = reset
el('clear').onclick = () => { raw.value = ''; reset(); raw.focus() }
el('run').onclick = run
el('download').onclick = () => {
  if (!result) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(result,null,2)], {type:'application/json'}))
  link.download = 'clean-desk-receipt.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
raw.value = Object.values(Triage.samples)[0]
run()

function saveMasked(content,mode) {
  const a=document.createElement('a')
  const json=mode==='json'
  a.href=URL.createObjectURL(new Blob([content],{type:json?'application/json':'text/plain;charset=utf-8'}))
  a.download='clean-desk-masked.'+(json?'json':'txt')
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
el('plain').onclick=()=>{ if(result)saveMasked(result.masked,'text') }
function checkWrap(box,badge) {
  const nodes=box.id==='tableBox' ? box.querySelectorAll('td:last-child') : [box]
  const wrapped=Array.from(nodes).some(node=>{
    const style=getComputedStyle(node)
    const line=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.2
    return node.scrollHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)>line*(node.textContent.split('\n').length+0.4)
  })
  badge.hidden=!(wrapped||box.scrollHeight>box.clientHeight+1||box.scrollWidth>box.clientWidth+1)
}
window.addEventListener('resize',()=>{
  if(result)checkWrap(el('masked'),el('ticketWrap'))
  if(!el('batch').hidden)checkWrap(el('tableBox').hidden?el('fileOutput'):el('tableBox'),el('fileWrap'))
})
