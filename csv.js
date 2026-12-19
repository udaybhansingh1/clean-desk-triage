'use strict'
// Keep the parser suspended between batches, including inside quoted records.
async function* records(blob, job) {
  let delimiter = job.delimiter || null
  let fields = [], value = '', quoted = false, closed = false, cr = false
  let size = 0, tick = performance.now()
  const invalid = () => { throw Error('Invalid CSV quoting or oversized record.') }
  for await (const chunk of blob.stream().pipeThrough(new TextDecoderStream('utf-8',{fatal:true}))) {
    for (const c of chunk) {
      size++
      if (!(size % 4096) && performance.now()-tick > 12) {
        await new Promise(resolve => setTimeout(resolve,0))
        tick = performance.now()
      }
      if (job.cancelled) return
      if (cr && c === '\n') { cr = false; continue }
      cr = false
      if (quoted) {
        if (c === '"') { quoted = false; closed = true }
        else value += c
      } else if (c === '"') {
        if (closed) value += '"'
        else if (value) invalid()
        quoted = true
        closed = false
      } else if ((delimiter ? c === delimiter : c === ',' || c === '\t') || c === '\r' || c === '\n') {
        fields.push(value)
        value = ''
        closed = false
        if (c === ',' || c === '\t') delimiter = c
        else {
          cr = c === '\r'
          yield fields
          fields = []
          size = 0
        }
      } else {
        if (closed) invalid()
        value += c
      }
    }
  }
  if (quoted) invalid()
  if (fields.length || value || closed) yield [...fields,value]
}

;(() => {
  const get = id => document.getElementById(id)
  const column = get('column'), panel = get('batch'), file = get('file')
  const rows = get('rows'), status = get('status')
  let current
  function controls(job) {
    get('stop').disabled = !job.running
    get('next').disabled = job.running || job.done || column.value === ''
    get('report').disabled = job.running || (!job.results.length && job.text===undefined)
    get('report').textContent=job.mode==='csv' ? (job.done?'Download CSV Report':'Download processed rows ('+job.results.length+')') : 'Download masked '+(job.mode==='json'?'JSON':'text')
  }
  function cancel() {
    if (current) {
      current.cancelled = true
      current.reader?.return().catch(()=>{})
    }
  }
  function summary(job) {
    const counts=Object.entries(job.hits).map(([k,n])=>k+': '+n).join(' · ')
    get('batchAudit').textContent=['Audit Log','Mode: '+job.mode,job.note,
      job.padding ? 'Padded '+job.padding+' trailing empty column(s).' : '',
      Object.values(job.hits).reduce((a,b)=>a+b,0)+' redacted',counts].filter(Boolean).join(' · ')
    showHits('batchHits',job.hits,job.mode==='csv'?'All processed rows':'Document')
  }
  async function readDocument(job,mode,reason='') {
    const raw=await job.blob.text()
    if (job!==current) return
    if (!raw.trim()) throw Error('Empty file')
    const result=Triage.documentText(raw,mode)
    Object.assign(job,{mode:result.mode, text:result.masked, hits:result.hits,
      done:true,running:false,results:[],padding:0,note:reason||result.note})
    rows.replaceChildren()
    get('tableBox').hidden=true
    get('fileOutput').hidden=false
    get('fileOutput').textContent=result.masked
    get('fileControls').hidden=true
    status.textContent='Complete · '+result.count+' redacted'
    summary(job)
    controls(job)
    checkWrap(get('fileOutput'),get('fileWrap'))
  }
  async function fail(job) {
    if (job!==current) return
    if (job.mode==='csv' && job.blob) {
      try { await readDocument(job,'text','Table could not be parsed. Scanned the entire file as text.'); return }
      catch { if(job!==current)return }
    }
    if (job !== current) return
    job.running = false
    job.done = true
    status.textContent = 'Empty or unreadable file. Choose a UTF-8 text file.'
    controls(job)
  }
  async function openFile(blob, selected = 'all') {
    cancel()
    const job = current = {blob, mode:'csv', results:[], padding:0, hits:Triage.emptyHits(), done:true}
    get('fileOutput').textContent=''
    get('fileOutput').hidden=true
    get('fileWrap').hidden=true
    get('tableBox').hidden=false
    get('fileControls').hidden=false
    showHits('batchHits',job.hits,'All rows')
    get('batchAudit').textContent = ''
    panel.hidden = false
    rows.replaceChildren()
    column.replaceChildren(new Option('All columns','all'))
    column.disabled = true
    controls(job)
    status.textContent = 'Reading headers…'
    panel.scrollIntoView({block:'start'})
    try {
      if (!blob) {
        if (location.protocol === 'file:') blob = new Blob([get('offlineCSV').content.textContent])
        else {
          const response = await fetch('edge-cases.csv')
          if (!response.ok) throw Error()
          blob = await response.blob()
        }
        job.blob = blob
      }
      if (job !== current) return
      const prefix=await blob.slice(0,8192).text()
      if(job!==current)return
      const ext=(blob.name||'edge-cases.csv').split('.').pop().toLowerCase()
      const first=prefix.split(/\r?\n/,1)[0].replace(/"(?:[^"]|"")*"/g,'')
      const json=ext==='json'||(!['csv','tsv','txt','log','md'].includes(ext)&&/^\s*[\[{]/.test(prefix))
      if(json||['txt','log','md'].includes(ext)||(!['csv','tsv'].includes(ext)&&!/[,\t]/.test(first))) {
        job.mode=json?'json':'text'
        await readDocument(job,job.mode)
        return
      }
      job.delimiter=first.includes('\t')?'\t':first.includes(',')?',':ext==='tsv'?'\t':','
      job.note=job.delimiter==='\t'?'TSV':'CSV'
      job.reader = records(blob,job)
      const {value:header} = await job.reader.next()
      if (job !== current) return
      if (!header?.some(name=>name.trim())) throw Error()

      job.header = header
      job.labels=header.map(name=>Triage.process(name,{batch:true}).masked)

      job.labels.forEach((name,i)=>column.add(new Option((i+1)+' · '+(name.trim()||'Unnamed'),String(i))))
      column.disabled = false
      column.value = selected
      status.textContent = 'Choose a text column to run the first 25 rows.'
      if (selected !== '') {
        job.done = false
        job.index = selected === 'all' ? null : Number(selected)
        await run(job)
      }
    } catch { fail(job) }
  }
  async function run(job) {
    if (job.running || job.done) return
    job.running = true
    job.stop = false
    controls(job)
    rows.replaceChildren()
    rows.parentElement.parentElement.scrollTop = 0
    try {
      for (let i=0;i<25 && !job.stop;i++) {
        status.textContent = 'Processing row '+(job.results.length+1)+'…'
        await new Promise(resolve=>setTimeout(resolve,8))
        if (job !== current || job.stop) break
        const record = job.pending || await job.reader.next()
        if (job !== current) return
        job.pending = null
        if (record.done) { job.done = true; break }
        const data = record.value
        if (data.length>job.width) {
          while(job.header.length<data.length){
            const extra='Extra column '+(job.header.length+1)
            job.header.push(extra)
            job.labels.push(extra)
            column.add(new Option(extra,String(job.header.length-1)))
            for(const prior of job.results) prior.splice(prior.length-Object.keys(job.hits).length,0,'')
          }
        }
        const {cells,hits,count,padded}=Triage.processRow(job.header,data)
        job.padding+=padded
        const fields=cells.map(cell=>cell.masked)
        const masked=job.index===null ? fields.map((value,i)=>job.labels[i]+': '+value).join('\n') : fields[job.index]
        for(const key in hits)job.hits[key]+=hits[key]
        const number=job.results.length+1
        job.results.push([number,count,...fields,...Object.values(hits)])
        const tr = rows.insertRow()
        tr.insertCell().textContent = number
        const caught = tr.insertCell()
        caught.textContent = count
        caught.title = Object.entries(hits).map(([key,n])=>Triage.categories[key]+' '+n).join(', ')
        const preview = tr.insertCell()
        preview.textContent = masked
        summary(job)
      }
      if (job !== current) return
      if (!job.done && !job.stop) {
        job.pending = await job.reader.next()
        job.done = job.pending.done
      }
      if (job !== current) return
      job.running = false
      summary(job)
      checkWrap(get('tableBox'),get('fileWrap'))
      status.textContent = (job.done?'Complete':job.stop?'Stopped':'Batch complete')+' · '+job.results.length+' rows processed · '+rows.rows.length+' shown'
      controls(job)
    } catch { fail(job) }
  }
  get('upload').onclick = ()=>file.click()
  file.onchange = ()=>{
    if (file.files.length) openFile(file.files[0])
    file.value = ''
  }
  get('cases').onclick = ()=>openFile(null,'1')
  column.onchange = ()=>openFile(current.blob,column.value)
  get('stop').onclick = ()=>{ current.stop = true }
  get('next').onclick = ()=>run(current)
  get('closeCSV').onclick = ()=>{
    cancel()
    current = null
    panel.hidden = true
    get('fileOutput').textContent=''
    rows.replaceChildren()
    column.replaceChildren()
    get('upload').focus()
  }
  function quote(value) {
    let text = String(value)
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text
    return '"' + text.replaceAll('"','""') + '"'
  }
  get('report').onclick = ()=>{
    if(current.mode!=='csv'){
      saveMasked(current.text,current.mode)
      return
    }
    const lines = [['Row #','Caught Count',...current.labels,...Object.values(Triage.categories)].map(quote).join(','),...current.results.map(row=>row.map(quote).join(','))]
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(['\ufeff',lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
    link.download = 'clean-desk-report.csv'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),10000)
  }
})()
