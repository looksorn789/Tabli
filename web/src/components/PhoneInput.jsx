import { useLayoutEffect, useRef, useState } from 'react'
import { countryOf, phoneAsTyped, showPhone, tidyPhone } from '../../../api/src/phone.js'

const digits = (v) => v.replace(/\D/g, '')
const PROBLEM = 'Please check this number. US numbers have 10 digits. For other countries, start with + and the country code.'
const countries = new Intl.DisplayNames(['en'], { type: 'region' })

// A phone field that adds the brackets and dashes as you type, and checks the number is real before the form is sent.
// Use it like an input: with `name` and `defaultValue`, or with `onValue(text)` to hear about each change.
export default function PhoneInput({ defaultValue = '', onValue, required, className, ...props }) {
  const ref = useRef(null)
  const [value, setValue] = useState(() => showPhone(defaultValue))
  const [left, setLeft] = useState(false) // they've finished typing, so it's fair to point out a mistake
  const caret = useRef(null) // how many digits are before the cursor
  const addedPlus = useRef(false) // we added the +, because there were too many digits for a US number

  const original = showPhone(defaultValue)
  const wrong = Boolean(value.trim()) && value !== original && !tidyPhone(value)
  const country = countryOf(value)

  useLayoutEffect(() => {
    ref.current.setCustomValidity(wrong ? PROBLEM : '')
    if (caret.current === null || document.activeElement !== ref.current) return
    let at = value.startsWith('+') ? 1 : 0
    for (let seen = 0; seen < caret.current && at < value.length; at++) if (/\d/.test(value[at])) seen++
    ref.current.setSelectionRange(at, at)
    caret.current = null
  })

  function change(e) {
    let typed = e.target.value
    let before = digits(typed.slice(0, e.target.selectionStart)).length
    // Deleting a bracket or dash deletes the digit before it, or the formatting would just put it back.
    if (e.nativeEvent.inputType === 'deleteContentBackward' && typed.length < value.length && digits(typed) === digits(value) && before > 0) {
      const all = digits(typed)
      typed = (typed.startsWith('+') ? '+' : '') + all.slice(0, before - 1) + all.slice(before)
      before--
    }
    if (!typed.startsWith('+')) addedPlus.current = false
    else if (addedPlus.current && digits(typed).length <= 10) typed = digits(typed)
    const next = phoneAsTyped(typed)
    if (next.startsWith('+') && !typed.startsWith('+')) addedPlus.current = true
    caret.current = Math.max(0, before - (digits(typed).length - digits(next).length))
    setValue(next)
    setLeft(false)
    onValue?.(next)
  }

  return (
    <>
      <input
        placeholder="(323) 555-0123"
        autoComplete="off"
        {...props}
        ref={ref}
        type="tel"
        required={required}
        value={value}
        onChange={change}
        onBlur={() => {
          setLeft(true)
          const tidy = tidyPhone(value)
          if (tidy && tidy !== value) {
            setValue(tidy)
            onValue?.(tidy)
          }
        }}
        aria-invalid={(left && wrong) || undefined}
        className={className}
      />
      {left && wrong ? (
        <span role="alert" className="text-sm font-normal text-red-400">
          {PROBLEM}
        </span>
      ) : (
        country && <span className="text-sm font-normal text-muted">{countries.of(country)} number</span>
      )}
    </>
  )
}
