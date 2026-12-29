import { AsYouType, parsePhoneNumberFromString } from 'libphonenumber-js/min'

// Phone numbers. The website imports this file too, so a form and the API always agree on what's a real number.
// US (and Canadian) numbers are written (323) 555-0123, and all others with their country code: +44 7911 123456.

// Any area code, as new ones are added every year.
const US = /^[2-9]\d{2}[2-9]\d{6}$/
const digitsOf = (v) => v.replace(/\D/g, '')

// The number tidied up, or null if it isn't one. More than 10 digits means it starts with a country code.
function parse(value) {
  const typed = typeof value === 'string' ? value.trim() : ''
  if (typed.length > 40 || !/^\+?[\d\s().-]+$/.test(typed)) return null
  const digits = digitsOf(typed)
  const abroad = typed.startsWith('+') || digits.length > 10
  const phone = parsePhoneNumberFromString(abroad ? `+${digits}` : digits, 'US')
  if (phone?.countryCallingCode === '1') return US.test(phone.nationalNumber) ? phone : null
  return phone?.isValid() ? phone : null
}
export function tidyPhone(value) {
  const phone = parse(value)
  return phone && (phone.countryCallingCode === '1' ? phone.formatNational() : phone.formatInternational())
}
// For showing numbers saved before they were checked like this.
export const showPhone = (value) => tidyPhone(value) ?? value ?? ''
// These share a country code, and most numbers fit them all: +44 7911 is far more likely British than from Guernsey.
const MAINLAND = { GG: 'GB', JE: 'GB', IM: 'GB', SJ: 'NO', AX: 'FI', CC: 'AU', CX: 'AU', VA: 'IT' }
// 'GB' for a British number; undefined for a US or Canadian one, or one that's incomplete.
export const countryOf = (value) => {
  const phone = parse(value)
  return phone && phone.countryCallingCode !== '1' ? (MAINLAND[phone.country] ?? phone.country) : undefined
}

// Adds the brackets, spaces and dashes to a number that's still being typed.
export function phoneAsTyped(value) {
  let digits = digitsOf(value)
  const plus = value.trim().startsWith('+')
  if (plus) return new AsYouType().input(`+${digits.slice(0, 15)}`)
  if (digits.length > 1 && digits[0] === '1') digits = digits.slice(1) // US area codes never start with 1
  if (digits.length > 10) return new AsYouType().input(`+${digits.slice(0, 15)}`)
  if (digits.length <= 3) return digits
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}${digits.length > 6 ? `-${digits.slice(6)}` : ''}`
}
