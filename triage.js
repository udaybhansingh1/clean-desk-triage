const Triage = (() => {
  const samples = {
    'Billing Outage': 'Checkout is down for all customers. Every payment attempt returns a 503 error.\n\nContact Maya at maya@example.com or +1 (202) 555-0142.\n\nAPI key: sk_test_7f9aX2pQ84mN\nAccount ID: 837491026451',
    'Login Loop': 'I’m stuck in a login loop after resetting my password. I can’t access the dashboard.\n\nEmail: sam@example.org\nPhone: 202-555-0111',
    'Refund Dispute': 'I requested a refund last week but the charge is still showing on my card 4111 1111 1111 1111. Please follow up at alex@example.com.'
  }
  const categories = {
    EMAIL:'Email', PHONE:'Phone', NAME:'Name / Column-aware',
    AGE:'Age', GENDER:'Gender', ZIP:'Postal / ZIP', TOKEN:'Tokens / Keys', NUMBER:'Cards / IDs', ADDRESS:'Address', CREDENTIAL:'Credentials'
  }
  const emptyHits = () => Object.fromEntries(Object.keys(categories).map(key=>[key,0]))
  const protectedText = /(?<!\d)(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T]\d{2}:\d{2}:\d{2})?|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})(?!\d)|\bv\d+(?:\.\d+){1,}\b|(?<!\d)\d+(?:\.\d+)?[ \t]*%|\b(?:HTTP(?: error)?|error|status|code)[ :]*(?:503|500|404)\b/gi
  const headerKey = text => String(text).replace(/([a-z\d])([A-Z])/g,'$1 $2')
    .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()

  function category(label) {
    const field=headerKey(label)
    if (/\b(?:pass ?words?|passwd|pwd|passphrase|credentials?|username|user name|login name|pin)\b/.test(field)) return 'CREDENTIAL'
    if (/\b(?:tokens?|keys?|secrets?|auth|authorization|session|apikey|sessionid|accesskey)\b/.test(field)) return 'TOKEN'
    if (/\b(?:e ?mails?|mailbox)\b/.test(field)) return 'EMAIL'
    if (/\b(?:phone|phones|telephone|mobile|cellphone|tel|fax|contact number)\b/.test(field)) return 'PHONE'
    if (/\b(?:ssn|social security|passport|tax id|national id|government id|driver s? ?licen[cs]e|iban|acct|account (?:id|no|number)|card (?:no|number)|credit card|cvv|cvc|personal id|employee id|customer id)\b/.test(field)) return 'NUMBER'
    if (/\b(?:age|dob|birthdate|date of birth)\b/.test(field)) return 'AGE'
    if (/\b(?:gender|sex)\b/.test(field)) return 'GENDER'
    if (/\b(?:zip|zipcode|postal|postcode)\b/.test(field)) return 'ZIP'
    if (/\b(?:address|addresses|street|residence|ip|ipv4|ipv6)\b/.test(field)) return 'ADDRESS'
    if (/\b(?:names?|firstname|lastname|fullname|surname|recipient|author)\b/.test(field) &&
        !/\b(?:product|model|company|file|device|item|project|application|app|brand|folder|host|organization|service)\b/.test(field)) return 'NAME'
    return ''
  }

  function process(raw, {column='', customer='', batch=false, force=''} = {}) {
    if (batch && raw == null) raw = ''
    if (typeof raw !== 'string' || (!batch && !raw.trim())) throw Error('Empty input')
    const hits = emptyHits()
    const hit = key => { hits[key]++; return '['+key+']' }
    if (!raw.trim()) return finish(raw,hits)
    const kind = force || category(column)
    if (kind==='TOKEN' && /^(?:\s*Authorization:\s*)?\s*Bearer\s+/i.test(raw)) {
      return finish(raw.replace(/^((?:\s*Authorization:\s*)?\s*Bearer\s+)([\s\S]*?)(\s*)$/i,
        (_,label,value,end)=>label+(!value||value==='[TOKEN]'?value:hit('TOKEN'))+end),hits)
    }
    // A fully sensitive field is replaced as one unit. Other fields always get a content scan.
    return finish(kind ? hit(kind) : maskText(raw,customer,headerKey(column),hit),hits)
  }
  function maskText(raw,customer,field,hit) {
    let text = raw
    // Preserve parameter names, URL structure and surrounding punctuation.
    text=text.replace(/(\b[a-z][\w+.-]*:\/\/)[^/\s@]+:[^/\s@]+@/gi,(_,scheme)=>scheme+hit('CREDENTIAL')+'@')
    text=text.replace(/([?&;](?:auth(?:orization)?|session(?:_?id)?|token|access_token|refresh_token|api_?key|key|secret|signature|sig|password|pwd)=)([^&#\s"'<>]+)/gi,
      (_,prefix,value)=>prefix+hit(/pass|pwd/i.test(prefix)?'CREDENTIAL':'TOKEN'))
    text=text.replace(/(\b(?:password|passwd|pwd|passphrase|credentials?|username|user_name|client_secret|api[_ -]?key|api[_ -]?token|access[_ -]?token|auth[_ -]?token|secret|token|session[_ -]?id|authorization)["']?[ \t]*[:=][ \t]*(?:(?:Bearer|Basic)[ \t]+)?)("[^"\r\n]*"|'[^'\r\n]*'|[^\s"',;<>}\]]+)/gi,
      (_,label,value,index,source)=>{
        if (value==='[TOKEN'||value==='[CREDENTIAL'||/^(?:Bearer|Basic)$/i.test(value)) return _
        const quote=/^['"]/.test(value)?value[0]:''
        if (!value.replace(/^["']|["']$/g,'').trim() || /^(?:go|click|navigate|visit|sign|log|follow|please|use|enter|reset|open|select|change|head|proceed|access|refer)$/i.test(value) && /password|passwd|pwd/i.test(label) && /\b(?:reset|change|forgot|recover|update)\b/i.test(source.slice(Math.max(0,index-55),index))) return _
        const end=!quote && value.endsWith('.')?'.':''
        return label+quote+hit(/password|passwd|pwd|passphrase|credential|user_?name|basic /i.test(label)?'CREDENTIAL':'TOKEN')+quote+end
      })
    text=text.replace(/(\b(?:SSN|social security(?: number)?|passport(?: number)?|national id|tax id|ID(?: number)?)[ \t]*(?:is\b|[:=#])?[ \t]*)([a-z]?\d[\d-]{5,}\d)\b/gi,
      (v,label,num,index,source)=>/^\d{4}-\d\d-\d\d$/.test(num)||/(?:product|ticket|model|file|item|order|app|device|post|build|serial)\s*$/i.test(source.slice(Math.max(index-20,0),index))?v:label+hit('NUMBER'))
    text=text.replace(/(?<![\w-])\d{3}-\d{2}-\d{4}(?![\w-])/g,(v,i,s)=>/product|model|version/i.test(s.slice(Math.max(0,i-20),i))?v:hit('NUMBER'))
    text=text.replace(/(\b(?:billing|shipping|home|street|mailing) address[ \t]*[:=][ \t]*)([^\n;]+)/gi,(_,label)=>label+hit('ADDRESS'))
    text=text.replace(/(\b(?:gender|age|sex)[ \t]*[:=][ \t]*)(\d{1,3}|male|female|non[- ]?binary|other)\b/gi,(_,label)=>label+hit(/age/i.test(label)?'AGE':'GENDER'))
    text=text.replace(/(\b(?:billing|address|postal|postcode|zip)(?: code)?(?: is)?[ \t:=#-]+)([A-Z]\d[A-Z] ?\d[A-Z]\d|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})\b/gi,(_,label)=>label+hit('ZIP'))

    // Match credential values independently of the label or URL path.
    text = text.replace(/(\/(?:api\/)?(?:tokens?|api[-_]?keys?)\/)([\w%+.-]*[\w%+-])/gi,
      (_,prefix)=>prefix+hit('TOKEN'))
    // Assignment values have already been masked. Only consume standalone bearer values.
    text = text.replace(/(\bBearer[ \t]+)([\w+/%=.-]*[\w+=%-])/gi,
      (_,prefix)=>prefix+hit('TOKEN'))
    // In prose, "the API key is important" is not an assignment.
    text = text.replace(/(\b(?:api[ _-]?key|token|secret)[ \t]+is[ \t]+)(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{12,}\b/gi,
      (_,prefix)=>prefix+hit('TOKEN'))
    text = text.replace(/\b(?:(?:sk|pk|rk|ghp|github_pat|glpat|xox[baprs])[_-][\w.-]{5,}|(?:api|tok|key|secret|token)[_-](?=[\w-]*\d)[\w-]{8,}|AKIA[A-Z0-9]{16}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/gi,()=>hit('TOKEN'))
    // Keep malformed social handles and template variables out of email matches.
    text = text.replace(/(?<![\w.+-])[\p{L}\d_][\p{L}\d._%+'-]{0,127}@[\p{L}\d-]+(?:\.[\p{L}\d-]+)*(?![\w-])/gu,
      (v,i,s)=>s[i-1]==='@' && !v.includes('.') ? v : hit('EMAIL'))
    text = text.replace(/(?<![\w.@+-])[\w][\w.%+'-]{0,127}(?:[ \t]*(?:\(at\)|\[at\])[ \t]*[\w-]+(?:[ \t]*(?:\.|\[dot\]|\(dot\)| dot )[ \t]*[\w-]+)*| at [\w-]+(?: dot |\[dot\]|\(dot\))[a-z]{2,})/gi,()=>hit('EMAIL'))
    const name = customer.trim()
    if (name && name.length <= 256 && /\p{L}/u.test(name) && !/^(?:unknown|none|null|n\/a)$/i.test(name)) {
      const literal = name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+')
      const exact = new RegExp('(?<![\\p{L}\\d@\\[])'+literal+'(?![\\p{L}\\d@\\]])','giu')
      text = text.replace(exact,()=>hit('NAME'))
    }
    // Require a clear introduction, greeting, signature or attribution.
    const generic = /^(?:The|This|That|My|Your|Please|Hello|Hi|There|As|Help|Dear|Team|Support|Us|Our|Me|You|Customer|Assistance|Contact|Service|Technical|Tech|Care|Details|Password|Issue|Product|Sales|Admin|Information|List|Info|Message|Problem|Thanks|Thank|Billing|Number|Address|Desk|Click|To|For|All|If|In|It|From|Here|We|What|How|Can|Email|Any|Some|First|On|After|No|An|And|At|By|User|Login|Refund|Payment|Order|Google|Microsoft|Apple|Facebook|Amazon|Android|Data|Yes|Why|When|Where|Do|See|Sorry|Just|With|Also|New|But|Windows|Update|Reply|One|Time|Today|Not|Ticket|Company|Website|Online|Store|File|Download|Error|Notice|Return|Request|Account|Mobile|Everyone|Again|More|Other|Outage|Loop|Dispute)\b/
    const person = "(?:\\p{Lu}['’])?\\p{Lu}\\p{Ll}+(?:[-'’]\\p{Lu}\\p{Ll}+)*(?:[ \\t]+(?:\\p{Lu}\\.?(?=\\s|,|$)|(?:\\p{Lu}['’])?\\p{Lu}\\p{Ll}+(?:[-'’]\\p{Lu}\\p{Ll}+)*)){0,2}"
    const cue = /(?:\b(?:[Mm]y [Nn]ame [Ii]s|[Cc]ustomer [Nn]ame\s*[:=]|[Ff]ull [Nn]ame\s*[:=]|[Cc]ontact(?: person)?[ \t]*:?|[Hh]ello|[Hh]i|[Hh]ey|[Dd]ear)[, \t]+|[Cc]ontact[ \t]*:?[ \t]*\n\s*|(?:^|\n)[Nn]ame:[ \t]+)(?:(?:Mr|Mrs|Ms|Dr)\.?[ \t]+)?/
    function names(pattern,kind) {
      text = text.replace(new RegExp('('+pattern.source+')('+person+')(?![\\p{L}\\d_-])','gu'),(all,prefix,value,index,s)=>{
        if (generic.test(value) || /(?:Info|Support|Service|Team|Help|Desk|Sales|Message|Product|Ticket|Solution|Solutions|File|Software|Manager|Department|Center|Company|Dispute|Outage|Loop)\b/.test(value)) return all
        const tail=s.slice(index+all.length)
        if (/^[Nn]ame:/.test(prefix.trim()) && /(?:file|product|software|folder|app|model)[: ]*$/i.test(s.slice(0,index))) return all
        if (/^[.@]\w|^[ \t]*\d+\.\w/.test(tail)) return all
        if (kind==='sign' && !/^(?:[.,!)]|[ \t]*(?:\n|$|I['’]|for help|[-—]))/.test(tail)) return all
        return prefix+hit('NAME')
      })
    }
    names(/\b(?:[Hh]er|[Hh]is) [Nn]ame is[ \t]+/,'cue')
    names(cue,'cue')
    // A signature may run into the next sentence when CSV text loses a newline.
    text = text.replace(/(\b(?:Thanks|Thank you|Regards)[!.]?\n\s*\n)(\p{Lu}\p{Ll}+)(?= the \p{Ll})/gu,
      (all,prefix,value)=>generic.test(value) || /^(?:Read|Find|Open|Tell|Show|Give|Send|Take|View|Have|Need|Look|Make|Note|Keep|Then|Save|Call|Name|List|Test|Type|Edit|Play|Sign|Last|Post|Copy|Check|Update|Select|Try|Use|Click)$/.test(value) ? all : prefix+hit('NAME'))
    text = text.replace(/(\b(?:[Tt]hanks|[Tt]hank you)[!,. \n-]+)\p{Lu}\p{Ll}+ "[\p{L} '-]+" \p{Lu}[\p{L}’'-]+/gu,(_,prefix)=>prefix+hit('NAME'))
    names(/\b(?:[Tt]hanks|[Tt]hank you|[Ss]incerely|[Bb]est regards|[Rr]egards)(?:[,!.: -]*\n[\s~-]*|[,!:.-][ .~-]*)/,'sign')
    text = text.replace(new RegExp("(?<![\\p{L}#'/])("+person+')(?= +(?:\\(@|<\\[EMAIL\\]))','gu'),v=>generic.test(v)?v:hit('NAME'))
    return text.split(new RegExp('('+protectedText.source+')','gi')).map((part,i)=>
      i%2 ? part : maskNumbers(part,field,hit)).join('')
  }

  function passesLuhn(digits) {
    if (/^(\d)\1+$/.test(digits)) return false
    let sum=0, double=false
    for (let i=digits.length-1;i>=0;i--) {
      let digit=Number(digits[i])
      if (double) digit*=2
      sum+=digit>9 ? digit-9 : digit
      double=!double
    }
    return sum%10===0
  }

  function maskNumbers(part,field,hit) {
    const postal = /\b(?:address|billing|zip|postal|postcode)\b/i
    // Explicit account labels can introduce grouped identifiers.
    part = part.replace(/(\b(?:account|acct|card)(?: (?:id|number|no\.?))?(?: is)?[ \t:#=-]+)(\d{2,6}(?:[ -]\d{2,6}){1,5})(?![\d-])/gi,
      (all,label,value)=>value.replace(/\D/g,'').length>=7 ? label+hit('NUMBER') : all)
    // Check the entire grouped candidate before a phone rule can consume a prefix.
    part=part.replace(/(?<![\w$])(?<!\d[ -])\d(?:[ -]?\d){12,18}(?!\w|[ -]\d)/g,(value,index)=>{
      if (!/[ -]/.test(value)) return value
      const digits=value.replace(/[ -]/g,'')
      const fourGroups=/^\d{4}(?:[ -]\d{4}){3}$/.test(value)
      return passesLuhn(digits)||fourGroups ? hit('NUMBER') : value
    })
    const numbers = /(?<![\w$])\(\d{3}\) \d{3}-\d{2,4}(?!\d)|(?<![\w$])\d{4}[ -]\d{3}[ -]\d{3}(?!\d)|(?<![\w$])(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]*\d{3}[ .-]*\d{4}(?!\d)|(?<![\w$])\+\d{1,3}(?:[ ()-]*\d){7,14}(?!\d)|(?<![\w$])\d{5}-\d{4}(?!\d)|(?<![\w$])\d{4,19}\b/g
    return part.replace(numbers,(value,index)=>{
      const before=part.slice(Math.max(0,index-125),index)
      const after=part.slice(index+value.length,index+value.length+16)
      const digits=value.replace(/\D/g,'')
      const context=before.split(/[;\n]/).pop()
      const direct=/\b(?:account|card|acct|iban|ssn)(?: (?:id|number|no\.?))?(?: is)?[ \t:#=-]*$/i

      if (direct.test(context)||direct.test(field)) return hit('NUMBER')
      if (!/^-\d/.test(after) && /^(?:\d{5}(?:-\d{4})?|\d{6})$/.test(value) &&
          (/^\d{5}-\d{4}$/.test(value)&&/\b\d{5} $/.test(context)||postal.test(field)||postal.test(context.split(/[.!?] +/).pop())||/(?:^|[\s,])[A-Z][a-z]+(?: [A-Z][a-z]+)*,? (?:[A-Z]{2}|[A-Z]\.[A-Z]\.) (?:[A-Z]{3} )?$/.test(context))) return hit('ZIP')
      const phone=/\b(?:phone|mobile|fax|tel|telephone|call|dial|hotline|toll free|contact)\b/i.test(field+' '+context)
      if (/(?:https?:\/\/|www\.)\S*$/i.test(context)||/(?:product|model|serial|file|version|order|ticket|item|price|code|id|number of|build|sku)[ "#:_=-]*(?:number|id|code|no\.?)?[ "#:_=-]*$/i.test(before)&&!phone) return value
      if (/\d\.?$/.test(before)||/^\.\d|^\w|^%/.test(after)) return value
      if (digits.length>=13 && digits.length<=19 && !value.startsWith('+') && !phone) {
        if (passesLuhn(digits)) return hit('NUMBER')
      }
      if (/^\d{8,11}$/.test(value) && before.endsWith('(') && after.startsWith(')')) return hit('PHONE')
      if (/^\(\d{3}\) \d{3}-\d{2,4}$/.test(value)) return hit('PHONE')
      if (value.startsWith('+') || (phone && digits.length>=7 && digits.length<=15) ||
          (/^1?\d{10}$/.test(digits) && !/^\d+$/.test(value)) ||
          (/^\d{10}$/.test(value) && !/["/=_-]$/.test(before))) return hit('PHONE')
      return value
    })
  }
  function finish(masked,hits) {
    const count = Object.values(hits).reduce((a,b)=>a+b,0)
    const severity = /\b(outage|down for all|all customers|data loss|breach|critical)\b/i.test(masked) ? 'P1'
      : /\b(login|locked out|blocked|failed|error|cannot access|urgent)\b/i.test(masked) ? 'P2' : 'P3'
    return {masked, count, severity, hits}
  }
  function processRow(header,data) {
    const customer = data[header.findIndex(h=>category(h)==='NAME')] || ''
    const hits = emptyHits()
    const cells=Array.from({length:Math.max(data.length,header.length)},(_,i)=>{
      const cell=process(data[i],{batch:true,column:header[i]||'',customer})
      for (const key in hits) hits[key]+=cell.hits[key]
      return cell
    })
    return {cells,hits,count:Object.values(hits).reduce((a,b)=>a+b,0), padded:Math.max(0,header.length-data.length)}
  }

  // Walk validated JSON tokens without serializing the object. Preserve duplicate
  // keys, number precision, whitespace and ordering, including nested arrays.
  function documentText(raw,mode) {
    if (mode!=='json') return {...process(raw),mode:'text'}
    try { JSON.parse(raw) } catch {
      return {...process(raw),mode:'text',note:'Invalid JSON. Scanned as text.'}
    }
    const hits=emptyHits(), stack=[{kind:'',next:''}]
    function scan(value,force) {
      const cell=process(value,{batch:true,force})
      for (const k in hits) hits[k]+=cell.hits[k]
      return cell.count ? JSON.stringify(cell.masked) : null
    }
    const masked=raw.replace(/"(?:[^"\\]|\\.)*"|[{}\[\]]|true|false|null|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?/g,(token,i)=>{
      const parent=stack[stack.length-1]
      if (token==='}'||token===']') {stack.pop();return token}
      if (token[0]==='"' && /^\s*:/.test(raw.slice(i+token.length))) {
        const key=JSON.parse(token)
        parent.next=category(key)||parent.kind
        return scan(key,'')||token
      }
      const kind=parent.next || parent.kind
      parent.next=''
      if(token==='{'||token==='[') {stack.push({kind,next:''});return token}
      if (token==='null'||token==='true'||token==='false') return token
      return scan(token[0]==='"'?JSON.parse(token):token,kind)||token
    })
    return {...finish(masked,hits),mode:'json'}
  }
  return {samples,process,processRow,documentText,categories,emptyHits,headerKey,category}
})()
if (typeof module !== 'undefined') module.exports = Triage
