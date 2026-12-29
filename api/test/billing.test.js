import { test } from 'node:test'
import assert from 'node:assert/strict'
import { billingStart, lastDay, monthlyInvoice, settle } from '../src/billing.js'

const client = (more) => ({ status: 'won', managed: true, wonAt: '2027-01-05T12:00:00.000Z', ...more })
const review = [{ stage: 'review', at: '2027-02-01T20:00:00.000Z' }]

test('billing starts at launch, or 30 days after review, whichever is first', () => {
  assert.equal(billingStart(client()), null)
  assert.equal(billingStart(client({ progress: review })), '2027-03-03')
  assert.equal(billingStart(client({ progress: review, launchedOn: '2027-02-10' })), '2027-02-10')
  assert.equal(billingStart(client({ progress: review, launchedOn: '2027-04-01' })), '2027-03-03')
  assert.equal(billingStart(client({ managed: undefined, launchedOn: '2027-02-10' })), '2027-01-05') // original terms
})

test('invoices fall on the same day each month, or the last day of a shorter one', () => {
  const c = client({ launchedOn: '2027-01-31' })
  assert.equal(monthlyInvoice(c, '2026-12'), null)
  assert.deepEqual(monthlyInvoice(c, '2027-01'), { due: '2027-01-31', through: '2027-02-27' })
  assert.deepEqual(monthlyInvoice(c, '2027-02'), { due: '2027-02-28', through: '2027-03-30' })
  assert.equal(monthlyInvoice(c, '2028-02').due, '2028-02-29')
})

test('cancelling lasts to the end of the month they’re in, or that they paid ahead', () => {
  const c = client({ launchedOn: '2027-01-20' })
  assert.equal(lastDay(c, '2027-01-10'), '2027-01-10') // not billing yet
  assert.equal(lastDay(c, '2027-01-20'), '2027-02-19')
  assert.equal(lastDay(c, '2027-02-19'), '2027-02-19')
  assert.equal(lastDay(c, '2027-02-20'), '2027-03-19')
  assert.equal(lastDay({ ...c, payments: { '2027-02': { status: 'paid' } } }, '2027-01-25'), '2027-03-19')
})

test('a cancellation takes effect after its last day, and no later month is invoiced', () => {
  const c = client({ launchedOn: '2027-01-20', cancelRequest: { at: '2027-01-25T20:00:00.000Z', endsOn: '2027-02-19' } })
  assert.equal(settle(c, '2027-02-19').status, 'won')
  assert.equal(settle(c, '2027-02-20').status, 'cancelled')
  assert.ok(monthlyInvoice(c, '2027-01'))
  assert.equal(monthlyInvoice(c, '2027-02'), null)
})

test('months away between cancelling and restarting aren’t owed', () => {
  const c = client({ launchedOn: '2027-01-20', gaps: [{ from: '2027-02-19', to: '2027-05-01' }] })
  assert.deepEqual(['01', '02', '03', '04', '05'].map((m) => Boolean(monthlyInvoice(c, `2027-${m}`))), [true, false, false, false, true])
})

test('stages saved twice in a row read as one, and going back to one later still counts', () => {
  const at = (stage, day, note) => ({ id: `${stage}${day}`, stage, at: `2027-01-${day}T12:00:00Z`, ...(note && { note }) })
  const read = settle({ status: 'won', progress: [at('kickoff', '01'), at('live', '02'), at('live', '03', 'Hi'), at('building', '04'), at('live', '05')] })
  assert.deepEqual(read.progress, [at('kickoff', '01'), { ...at('live', '02'), note: 'Hi' }, at('building', '04'), at('live', '05')])
})
