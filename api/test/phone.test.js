import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countryOf, phoneAsTyped, showPhone, tidyPhone } from '../src/phone.js'

test('US numbers are saved one way, however they’re written', () => {
  for (const v of ['3239292312', '323 929 2312', '(323) - 929 - 2312', '1 323 929 2312', '+13239292312']) assert.equal(tidyPhone(v), '(323) 929-2312', v)
  assert.equal(countryOf('3239292312'), undefined)
})

test('numbers from other countries keep their country code, and are checked', () => {
  assert.equal(tidyPhone('+447911123456'), '+44 7911 123456')
  assert.equal(tidyPhone('447911123456'), '+44 7911 123456') // too long for a US number, so it's a country code
  assert.equal(tidyPhone('+66 81 234 5678'), '+66 81 234 5678')
  assert.deepEqual([countryOf('+447911123456'), countryOf('+66812345678')], ['GB', 'TH'])
})

test('numbers that can’t be real are refused', () => {
  for (const v of ['', undefined, '352323233', '9292312', '32392923123', '1234567890', '+44 12', '+999 123 4567 89', 'call me', '323 929 2312 ext 5']) assert.equal(tidyPhone(v), null, String(v))
  assert.equal(showPhone('9292312'), '9292312') // one saved long ago is still shown
})

test('it’s formatted while typing', () => {
  const steps = []
  for (let i = 1; i <= 10; i++) steps.push(phoneAsTyped('3239292312'.slice(0, i)))
  assert.deepEqual(steps, ['3', '32', '323', '(323) 9', '(323) 92', '(323) 929', '(323) 929-2', '(323) 929-23', '(323) 929-231', '(323) 929-2312'])
  assert.equal(phoneAsTyped('447911123456'), '+44 7911 123456')
  assert.equal(phoneAsTyped('+66812345678'), '+66 81 234 5678')
})
