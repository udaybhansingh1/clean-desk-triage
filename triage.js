const Triage = (() => {
  const samples = {
    'Billing Outage': 'Checkout is down for all customers. Every payment attempt returns a 503 error.\n\nContact Maya at maya@example.com or +1 (202) 555-0142.\n\nAPI key: sk_test_7f9aX2pQ84mN\nAccount ID: 837491026451',
    'Login Loop': 'I’m stuck in a login loop after resetting my password. I can’t access the dashboard.\n\nEmail: sam@example.org\nPhone: 202-555-0111',
    'Refund Dispute': 'I requested a refund last week but the charge is still showing on my card 4111 1111 1111 1111. Please follow up at alex@example.com.'
  }
  const rules = [
    ['TOKEN', /\b(?:(?:sk|pk|rk|ghp|github_pat|glpat|xox[baprs]|api|tok|key|secret|token)[_-][\w.-]{5,}|AKIA[A-Z0-9]{16}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/gi],
    ['EMAIL', /(?<![\p{L}\d.!#$%&'*+/=?^_`{|}~-])[\p{L}\d.!#$%&'*+/=?^_`{|}~-]+@[\p{L}\d.-]*[\p{L}\d]/gu],
  ]
  const categories = {
    EMAIL:'Email', PHONE:'Phone', NAME:'Name / Column-aware',
    AGE:'Age', GENDER:'Gender', ZIP:'Postal / ZIP', TOKEN:'Tokens / Keys', NUMBER:'Cards / IDs'
  }
  const emptyHits = () => Object.fromEntries(Object.keys(categories).map(key=>[key,0]))
  const protectedText = /(?<!\d)(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T]\d{2}:\d{2}:\d{2})?|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})(?!\d)|\bv\d+(?:\.\d+){1,}\b|(?<!\d)\d+(?:\.\d+)?[ \t]*%|\b(?:HTTP(?: error)?|error|status|code)[ :]*(?:503|500|404)\b/gi
  const privateFields = new Map([['customer name','NAME'],['customer email','EMAIL'],['customer age','AGE'],['customer gender','GENDER']])
  const keep = new Set(['ticket id','product purchased','date of purchase','ticket type','ticket subject','ticket status','ticket priority','ticket channel','first response time','time to resolution','customer satisfaction rating'])
  const headerKey = text => text.trim().toLowerCase().replace(/[_ -]+/g,' ')
  function process(raw, {column='', customer='', batch=false} = {}) {
    if (batch && raw == null) raw = ''
    if (typeof raw !== 'string' || (!batch && !column && !/[\p{L}\d]/u.test(raw)) ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(raw)) throw Error('Invalid ticket')
    const hits = emptyHits()
    const hit = key => { hits[key]++; return '['+key+']' }
    let masked = raw
    const field = headerKey(column)
    if (!field && !batch) {
      const table = pastedTable(raw)
      if (table) return table
    }
    if (!raw.trim() || keep.has(field)) return finish(raw,hits)
    if (privateFields.has(field)) masked = hit(privateFields.get(field))
    else {
      masked = masked.replace(/(\b(?:Bearer[ \t]+|(?:api[ _-]?(?:key|token)|access[ _-]?token|secret|token|authorization)[ \t]*(?:[:=]|is\b)[ \t]*["']?(?:Bearer[ \t]+)?))([\w+\/=.-]*[\w+\/=-])/gi,
        (_,prefix)=>prefix+hit('TOKEN'))
      for (const [kind,pattern] of rules)
        masked = masked.replace(pattern,()=>hit(kind))
      const name = customer.trim()
      if (name && name.length <= 256 && /\p{L}/u.test(name) && !/^(?:unknown|none|null|n\/a)$/i.test(name)) {
        const literal = name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+')
        const exact = new RegExp('(?<![\\p{L}\\d@\\[])'+literal+'(?![\\p{L}\\d@\\]])','giu')
        masked = masked.replace(exact,()=>hit('NAME'))
      }
      // Require an explicit identity cue for inferred names.
      masked = masked.replace(/(\b(?:[Mm]y name is|[Cc]ustomer [Nn]ame\s*[:=]|[Nn]ame\s*[:=])[ \t]+)(\p{Lu}\p{Ll}+(?:[-']\p{Lu}\p{Ll}+)?(?:[ \t]+\p{Lu}\p{Ll}+){1,2})(?![\p{L}\d])/gu,
        (match,cue,value)=>/\b(?:Support|Ticket|Billing|Login|Refund|Customer|Service|Team|Payment|Outage|Loop|Dispute)\b/.test(value) ? match : cue+hit('NAME'))

      masked = masked.replace(/(\b(?:[Cc]ontact|[Hh]ello|[Hh]i|[Hh]ey|[Dd]ear)[ \t]+)(\p{Lu}\p{Ll}+(?:[ '-]\p{Lu}\p{Ll}+){0,2})(?![\p{L}\d])/gu,
        (match,cue,value)=>/\b(?:Support|Billing|Customer|Service|Team|Help|Desk|Sales|There|Us|Admin)\b/.test(value) ? match : cue+hit('NAME'))
      const postal = /\b(?:address|billing|zip(?: code)?|postal(?: code)?|postcode)\b/i
      // Split around dates so adjacent phone numbers are evaluated separately.
      masked = masked.split(new RegExp('('+protectedText.source+')','gi')).map((part,i)=>{
        if (i%2) return part
        return part.replace(/\+?\(?\d(?:[ ().\t-]*\d){6,}|\b\d{4,6}\b/g,(value,index)=>{
          const before = part.slice(Math.max(0,index-120),index)
          const digits = value.replace(/\D/g,'').length
          const id = /\b(?:id|card|account|order|identifier|ssn)\b/i.test(field) ||
            /\b(?:id|card|account|order|identifier|ssn)(?: number)?\s*[:#-]?\s*$/i.test(before)
          if (!id && /^\d{5}(?:-\d{4})?$|^\d{6}$/.test(value) &&
              (postal.test(field) || postal.test(before.split(/[;\n]/).pop()))) return hit('ZIP')
          if (digits < 7 && !(id && /\b(?:account|card)\b/i.test(field+' '+before))) return value
          return hit(id || digits > 15 || (digits >= 13 && !value.startsWith('+') && !/phone|mobile|tel/i.test(field+' '+before.slice(-12))) ? 'NUMBER':'PHONE')
        })
      }).join('')
    }
    return finish(masked,hits)
  }
  function finish(masked,hits) {
    const count = Object.values(hits).reduce((a,b)=>a+b,0)
    const severity = /\b(outage|down for all|all customers|data loss|breach|critical)\b/i.test(masked) ? 'P1'
      : /\b(login|locked out|blocked|failed|error|cannot access|urgent)\b/i.test(masked) ? 'P2' : 'P3'
    return {masked, count, severity, hits}
  }
  function processRow(header,data) {
    if (data.length > header.length) throw Error('Extra columns')
    const padded = header.length-data.length
    data = data.concat(Array(padded).fill(''))
    const customer = data[header.findIndex(h=>headerKey(h)==='customer name')] || ''
    const cells = new Array(header.length)
    const hits = emptyHits()
    for (const structured of [true,false]) {
      header.forEach((column,i)=>{
        const field = headerKey(column)
        if ((privateFields.has(field) || keep.has(field)) !== structured) return
        const cell = cells[i] = process(data[i],{batch:true,column,customer})
        for (const key in hits) hits[key] += cell.hits[key]
      })
    }
    return {cells,hits,padded,count:Object.values(hits).reduce((a,b)=>a+b,0)}
  }
  // Preserve original separators, quoting and newlines when masking a pasted table.
  function pastedTable(raw) {
    const first = raw.split(/\r?\n/,1)[0]
    const sep = first.includes('\t') ? '\t' : ','
    const known = first.split(sep).some(h=>{
      const key = headerKey(h.replace(/^"|"$/g,''))
      return privateFields.has(key) || keep.has(key) || key==='ticket description'
    })
    if (!known || !raw.includes('\n')) return null
    const token = sep==='\t' ? /("(?:[^"]|"")*"|[^\t\r\n]*)(\t|\r?\n|$)/y : /("(?:[^"]|"")*"|[^,\r\n]*)(,|\r?\n|$)/y
    const hits = emptyHits()
    let header, cells=[], output='', pos=0, padded=0
    while (pos < raw.length || cells.length) {
      token.lastIndex = pos
      const m = token.exec(raw)
      if (!m) throw Error('Malformed row')
      const [,source,end] = m
      pos = token.lastIndex
      const quoted = source.startsWith('"')
      if (quoted && !source.endsWith('"')) throw Error('Malformed quote')
      cells.push({source,quoted,value:quoted ? source.slice(1,-1).replaceAll('""','"') : source})
      if (end===sep) continue
      const values = cells.map(c=>c.value)
      if (!header) { header=values; output+=first }
      else if (values.length>1 || values[0]) {
        const row = processRow(header,values)
        for (const key in hits) hits[key]+=row.hits[key]
        padded += row.padded
        output += row.cells.map(({masked},i)=>{
          const c=cells[i] || {source:"",value:"",quoted:false}
          if (c.value===masked) return c.source
          return c.quoted ? '"'+masked.replaceAll('"','""')+'"' : masked
        }).join(sep)
      }
      output+=end
      cells=[]
    }
    return {...finish(output,hits),padded}
  }
  return {samples, process, processRow, categories, emptyHits, headerKey}
})()
if (typeof module !== 'undefined') module.exports = Triage
