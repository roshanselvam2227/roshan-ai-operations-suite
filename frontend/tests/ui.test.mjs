import test from 'node:test'
import assert from 'node:assert/strict'
import { route, num, money, validateFile, reduced, advise, match } from '../src/lib.ts'
test('home and direct product routing', () => {
  assert.equal(route('#no-page').page, 'home')
  assert.deepEqual(route('#inventory/RM-010'), { page: 'inventory', id: 'RM-010' })
})
test('no unmeasured values in number formatting', () => {
  assert.equal(money(41094.5), 'RM 41,094.50')
  assert.equal(num(0), '0')
})
test('upload checks reject size and type before transfer', () => {
  assert.throws(() => validateFile({ name: 'x.exe', size: 14 }, '.txt'))
  assert.throws(() => validateFile({ name: 'x.pdf', size: 11000000 }, '.pdf'))
  validateFile({ name: 'Products.CSV', size: 55 }, '.csv,.xlsx')
})
test('motion preferences and searchable labels', () => {
  assert.ok(reduced('no', true))
  assert.ok(reduced('yes', false))
  assert.ok(!reduced('no', false))
  assert.ok(match(['RM-005', 'hinge'], ' rm-005 '))
})
test('task chooser maps goals and handles no match', () => {
  for (const [q, p] of [
    ['low stock', 'inventory'],
    ['Spreadsheet', 'analyst'],
    ['approvals', 'knowledge'],
    ['reduce costs', 'workflow'],
    ['Compare models', 'benchmark'],
    ['weather', undefined],
  ])
    assert.equal(advise(q), p)
})
import {outlook} from '../src/lib.ts'
test('timeline counts a receipt once and carries no missed demand into the next day',()=>{
  const days=outlook({available:2,held:50,incoming:7,receipt:'2026-12-22',quantity:40,predicted:[['2026-12-21',4],['2026-12-22',1],['2026-12-23',5]]},'2026-12-20')
  assert.deepEqual(days.map(d=>d.end),[2,0,6,1])
  assert.equal(days[1].short,2)
})
