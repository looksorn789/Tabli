import { useState } from 'react'
import { field, primary, quiet } from './ui.jsx'
import PhoneInput from '../components/PhoneInput.jsx'

// Adding a lead yourself, such as a business you want to contact. Only a name or a business is needed.
export default function AddLead({ plans, sections, sectionId, onAdd, onClose }) {
  const [busy, setBusy] = useState(false)
  const [business, setBusiness] = useState('')
  const label = 'flex flex-col gap-1.5 text-sm font-medium'
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        setBusy(true)
        const ok = await onAdd(Object.fromEntries(new FormData(form)))
        setBusy(false)
        // Stays open for the next one.
        if (ok) {
          form.reset()
          setBusiness('')
          form.elements.name.focus()
        }
      }}
      className="mt-6 rounded-3xl border border-line bg-surface p-6"
    >
      <h2 className="font-semibold">Add a lead</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className={label}>
          Full name
          <input name="name" required={!business.trim()} autoFocus maxLength={100} placeholder={business.trim() ? 'If you know it' : ''} className={field} />
        </label>
        <label className={label}>
          Business name
          <input name="business" value={business} onChange={(e) => setBusiness(e.target.value)} maxLength={120} className={field} />
        </label>
        <label className={label}>
          Phone (optional)
          <PhoneInput name="phone" className={field} />
        </label>
        <label className={label}>
          Email (optional)
          <input name="email" type="email" maxLength={200} className={field} />
        </label>
        <label className={label}>
          Current website (optional)
          <input name="website" maxLength={200} className={field} />
        </label>
        <label className={label}>
          Interested in
          <select name="plan" className={field}>
            <option value="">Not sure yet</option>
            {plans.map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
          </select>
        </label>
        <label className={label}>
          Section
          <select name="sectionId" defaultValue={sectionId ?? ''} className={field}>
            <option value="">None</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`${label} sm:col-span-2`}>
          About them (optional)
          <input name="message" maxLength={2000} placeholder="Where you found them, what they need…" className={field} />
        </label>
      </div>
      <div className="mt-5 flex justify-end gap-3">
        <button type="button" onClick={onClose} className={quiet}>
          Done
        </button>
        <button type="submit" disabled={busy} className={primary}>
          {busy ? 'Adding…' : 'Add lead'}
        </button>
      </div>
    </form>
  )
}
