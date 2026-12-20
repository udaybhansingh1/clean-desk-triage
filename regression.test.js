const assert = require('node:assert/strict')
const {process:mask} = require('./triage')
for (const date of ['2021-03-22','2021/03/22','22.03.2021','03-22-2021']) {
  const result = mask(date+' 202-555-0142')
  assert.equal(result.masked,date+' [PHONE]')
  assert.equal(result.hits.PHONE,1)
}
assert.equal(mask('Alex Jones',{column:'Customer Name'}).masked,'[NAME]')
assert.equal(mask('Hello Alex Jones',{customer:'alex jones'}).masked,'Hello [NAME]')
assert.equal(mask('My name is Alex Jones.').masked,'My name is [NAME].')
assert.equal(mask('Login Loop and Billing Outage').count,0)
assert.equal(mask('Order 90210').count,0)
assert.equal(mask('Billing address ZIP 90210-1234').hits.ZIP,1)
assert.equal(mask('560001',{column:'Postal Code'}).hits.ZIP,1)
const text = 'Test '.repeat(2400)+'sam@example.org'
assert.equal(mask(text,{batch:true,column:'Ticket Description'}).masked,'Test '.repeat(2400)+'[EMAIL]')
console.log('Redaction regression checks passed')
const schema=['Ticket ID','Customer Name','Customer Email','Customer Age','Customer Gender','Product Purchased','Date of Purchase','Ticket Type','Ticket Subject','Ticket Description','Ticket Status','Resolution','Ticket Priority','Ticket Channel','First Response Time','Time to Resolution','Customer Satisfaction Rating']
const description='  Contact Maya at maya@example.org or +1 (503) 555-0142. HTTP 503, 500, 404 v2.4.1 99.5% 2021-03-22 01:02:03 billing zip code is: 71701. API key: sk_test_ABCDE. Bearer abcXYZ123! Account 12345678  '
const expected='  Contact [NAME] at [EMAIL] or [PHONE]. HTTP 503, 500, 404 v2.4.1 99.5% 2021-03-22 01:02:03 billing zip code is: [ZIP]. API key: [TOKEN]. Bearer [TOKEN]! Account [NUMBER]  '
assert.equal(mask(description).masked,expected)
const row=['123456789','Maya Lee','a@example.org','25','Female','123456789','2021-03-22','Billing','Contact Maya',description,'Open','','High','Email','  ','','5']
const target=[...row]
target.splice(1,4,'[NAME]','[EMAIL]','[AGE]','[GENDER]')
target[8]='Contact [NAME]'
target[9]=expected
const T=require('./triage')
assert.deepEqual(T.processRow(schema,row).cells.map(c=>c.masked),target)
assert.equal(mask('Customer Name,Email\nAlex,one@example.com,extra').masked,'Customer Name,Email\nAlex,[EMAIL],extra')
assert.equal(mask('  Hi Maya,\n'+text+'  ').masked,'  Hi [NAME],\n'+'Test '.repeat(2400)+'[EMAIL]  ')
console.log('Schema, formatting and rulebook checks passed')

const cases = [
  ['My name is Maya. My Name is Maya.', 'My name is [NAME]. My Name is [NAME].'],
  ['Contact:\n\nMaya L. Stone','Contact:\n\n[NAME]'],
  ['Hi, Mr. Smith','Hi, Mr. [NAME]'],
  ['Contact Maya L. Stone via email','Contact [NAME] via email'],
  ['Thanks!\n\n-Maya "May" McKenzie','Thanks!\n\n-[NAME]'],
  ['Thanks. ~Maya\n','Thanks. ~[NAME]\n'],
  ['Thanks,\n\nMaya','Thanks,\n\n[NAME]'],
  ['— Maya Stone (@sample)','— [NAME] (@sample)'],
  ['maya[at]example[dot]org','[EMAIL]'],
  ['maya (at) example.org','[EMAIL]'],
  ['maya at example dot org','[EMAIL]'],
  ['https://example.org/api/token/a1b2c3d4?x=1','https://example.org/api/token/[TOKEN]?x=1'],
  ['https://example.org/?api_key=abc12345&mode=test','https://example.org/?api_key=[TOKEN]&mode=test'],
  ['Portland, OR 97201','Portland, OR [ZIP]'],
  ['Phone 0412 345 678','Phone [PHONE]'],
  ['1-202-555-0142 3','[PHONE] 3'],
  ['Account ID: 1234-5678-9012','Account ID: [NUMBER]'],
  ['https://example.org/token/abc1234567/status','https://example.org/token/[TOKEN]/status'],
  ['Account number: 123456789','Account number: [NUMBER]'],
  ['Card 4111 1111 1111 1111','Card [NUMBER]'],
  ['4111111111111111','[NUMBER]'],
  ['Email maya@example.org','Email [EMAIL]']
]
for (const [input,output] of cases) {
  assert.equal(mask(input).masked,output)
  const result=require('./triage').processRow(['Ticket Description','Customer Age'],[input,'30'])
  assert.equal(result.cells[0].masked,output)
  assert.equal(result.cells[1].masked,'[AGE]')
}
for (const input of [
  'Thanks!\n\nRead the instructions.',
  'Contact Info: Contact Information. Contact List. Contact Me. Contact Message.',
  'Hi This problem persists. Contact The team.',
  'Product Name: Portable Home Kit', 'Card Name: Graphic Hardware Edition',
  'API-based service, key_name, key_property, token_count',
  'Product ID: 1234567890', 'Product code: 2020-10-1234',
  '1 2 3 4 5 6 7 8 9 10 11', '$12.99 23.45', '1999-2021',
  'https://example.org/status/1234567890123456', 'v2.4.1 10.20.30.40',
  'Version 12.34.56.7890','ZIP unavailable. Order 12345',
  '#value@product_purchased --@sample', '1.12345678901234'
]) assert.equal(mask(input).masked,input)
console.log('Description and false-positive regressions passed')

const fields=['firstName','primary_email','mobilePhone','age','Gender','shipping_Address','ssn','accessToken','key','pwd','Product Name','Ticket ID','note']
const values=['Ada','ab','123',22,'F','test','123','sample','k','p','Widget','12345','test@example.org'].map(String)
const masked=['[NAME]','[EMAIL]','[PHONE]','[AGE]','[GENDER]','[ADDRESS]','[NUMBER]','[TOKEN]','[TOKEN]','[CREDENTIAL]','Widget','12345','[EMAIL]']
assert.deepEqual(T.processRow(fields,values).cells.map(c=>c.masked),masked)
assert.equal(T.processRow(['x','y','z'],['a']).padded,2)
assert.equal(T.processRow(['Ticket Subject'],['email me at test@example.com']).cells[0].hits.EMAIL,1)
assert.equal(mask('unrelated,\t"\nhello\n').masked,'unrelated,\t"\nhello\n')
assert.equal(mask('https://host.test/?token=abc&auth=def&key=ghi&session=jkl&ok=1').masked,'https://host.test/?token=[TOKEN]&auth=[TOKEN]&key=[TOKEN]&session=[TOKEN]&ok=1')
assert.equal(mask('password: go to settings').masked,'password: [CREDENTIAL] to settings')
assert.equal(mask('reset your password: go to settings').count,0)
assert.equal(mask('password: " "').count,0)
assert.equal(mask('username=test password="test example"').hits.CREDENTIAL,2)
assert.equal(mask('SSN 123-45-6789').masked,'SSN [NUMBER]')
assert.equal(mask('postal code K1A 0B1').hits.ZIP,1)
const source='{"list":[{"passWord":"alpha","email":"abc","notes":"Hi Maya, test@example.org"}],"session":"s","n":900719925474099321,"n":1}'
const json=T.documentText(source,'json')
assert.equal(json.masked,'{"list":[{"passWord":"[CREDENTIAL]","email":"[EMAIL]","notes":"Hi [NAME], [EMAIL]"}],"session":"[TOKEN]","n":900719925474099321,"n":1}')
assert.equal(T.documentText('{"password":"abc"','json').mode,'text')
assert.equal(T.documentText('{"password":"abc"','json').masked,'{"password":"[CREDENTIAL]"')
console.log('Independent input paths and adaptive field tests passed')

for (const secret of ['abc123','sk_test_Example123','eyJabc.def.ghi','test+secret/=']) {
  const result=mask('Authorization: Bearer '+secret)
  assert.equal(result.masked,'Authorization: Bearer [TOKEN]')
  assert.equal(result.count,1)
  assert.equal(result.hits.TOKEN,1)
  assert.equal(mask(result.masked).masked,result.masked)
}
assert.equal(mask('Bearer abc123').masked,'Bearer [TOKEN]')
assert.equal(mask('api_key=demo token=xyz').masked,'api_key=[TOKEN] token=[TOKEN]')
assert.equal(T.documentText('{"Authorization":"Bearer abc123"}','json').masked,'{"Authorization":"Bearer [TOKEN]"}')
for(const prose of ['Press the key to continue.', 'The API key is important.', 'The token is expired.', 'Authorization: Bearer']) {
  assert.equal(mask(prose).masked,prose)
}
for (const candidate of ['4543 5643 2345 4444','4543-5643-2345-4444','3782 822463 10005','4222-2222-2222-2']) {
  const result=mask('hey '+candidate)
  assert.equal(result.masked,'hey [NUMBER]')
  assert.equal(result.hits.NUMBER,1)
}
for(let length=13;length<=19;length++){
  const prefix='4'+'1'.repeat(length-2)
  const grouped=d=> (prefix+d).match(/.{1,4}/g).join('-')
  const matches=Array.from({length:10},(_,d)=>{
    const out=mask(grouped(d))
    assert.equal(out.masked,out.hits.NUMBER?'[NUMBER]':grouped(d))
    return out.hits.NUMBER
  })
  assert.equal(matches.reduce((a,b)=>a+b),length===16?10:1)
}
const protectedLine='HTTP 503 on 2021-03-22 12:34:56 with v2.4.1'
assert.equal(mask(protectedLine).masked,protectedLine)
assert.equal(mask('3782 822463 10006').masked,'3782 822463 10006')
console.log('Bearer, prose and grouped payment number regressions passed')
