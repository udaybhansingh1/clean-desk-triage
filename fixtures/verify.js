// Run with Node.js 22+ from the repository root. No real ticket files are read.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const Triage = require('../triage')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8')

async function verify() {
  // The browser adapter registers handlers at load time. Stub its idle controls.
  const context = vm.createContext({
    document: { getElementById: () => ({}) },
    performance, TextDecoderStream, setTimeout, Triage
  })
  vm.runInContext(read('../csv.js'), context)
  const sample = read('edge-cases.sample.txt')
  const records = []
  for await (const row of context.records(new Blob([sample]), {delimiter:'\t'})) {
    records.push(row)
  }
  assert.equal(records.length, 2)
  const [headers, values] = records
  assert.equal(headers.length, 17)
  assert.equal(values.length, 15)
  const result = Triage.processRow(headers, values)
  assert.equal(result.padded, 2)
  assert.equal(result.cells.length, 17)
  assert.equal(result.cells[15].masked, '')
  assert.equal(result.cells[16].masked, '')
  assert.equal(result.cells[6].masked, '2021-03-22')
  assert.equal(result.cells[9].masked,
    'HTTP 503\t"retry" on 2021-03-22 09:08:07\nContact [NAME] at [EMAIL] or [PHONE].')
  assert.equal(result.cells[1].masked, '[NAME]')
  assert.equal(result.cells[2].masked, '[EMAIL]')
  assert.equal(result.cells[3].masked, '[AGE]')
  assert.equal(result.cells[4].masked, '[GENDER]')
  const pasted = Triage.process(sample).masked
  assert.equal(pasted.split('\t').length, sample.split('\t').length)
  assert.ok(pasted.includes('2021-03-22 09:08:07'))
  assert.ok(pasted.includes('Contact [NAME] at [EMAIL] or [PHONE]'))
  assert.equal(Triage.process('a,b\n1,2,3').masked, 'a,b\n1,2,3')
  console.log('Passed date preservation, quoted TSV recovery and textarea isolation')
}
verify().catch(error => { console.error(error); process.exitCode = 1 })
