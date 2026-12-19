const assert = require('node:assert/strict')
const {process:mask,processRow} = require('./triage')
assert.equal(mask('Contact at demo@example.org').masked,'Contact at [EMAIL]')
assert.equal(mask('Outage').severity,'P1')
assert.equal(mask('Login error').severity,'P2')
assert.equal(mask('Refund').severity,'P3')
for(const date of ['2021-03-22','2021-03-22 09:08:07']) {
  const out = mask(date+' call 202-555-0142')
  assert.equal(out.masked,date+' call [PHONE]')
  assert.equal(out.hits.PHONE,1)
}
const fields=['Ticket ID','Ticket Description',...Array.from({length:15},(_,i)=>'field'+i)]
const values=['1','"a\tquoted ""word""\nhelp@example.org"',...Array(13).fill('ok')]
const input=fields.join('\t')+'\n'+values.join('\t')
const output=mask(input)
assert.equal(output.padded,2)
assert.equal(output.masked,input.replace('help@example.org','[EMAIL]')+'\t\t')
assert.equal(processRow(fields,values).padded,2)
