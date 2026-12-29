import { useState } from 'react'
import { showPhone } from '../../../api/src/phone.js'
import PhoneInput from '../components/PhoneInput.jsx'
import { SITE_STATUSES, isClient, planPrices, siteName } from './shared.js'
import { Section, field, primary, quiet } from './ui.jsx'

const dateOnly = (isoTime) => (isoTime ? new Date(isoTime).toLocaleDateString('en-CA') : '')

// `part` is 'contact' (a client's own details), 'website' (one website's plan and dates) or 'all' (someone who isn't a
// client yet). `onClose` is called after saving, or on Cancel.
export default function EditForm({ lead, plans, part, onSave, onClose }) {
  const client = isClient(lead)
  const initial = {
    business: lead.business ?? '',
    name: lead.name ?? '',
    phone: showPhone(lead.phone),
    email: lead.email ?? '',
    website: lead.website ?? '',
    plan: lead.plan ?? '',
    buildFee: lead.buildFee ?? '',
    monthlyFee: lead.monthlyFee ?? '',
    siteName: lead.siteName ?? '',
    domain: lead.domain ?? '',
    siteStatus: lead.siteStatus ?? '',
    wonOn: dateOnly(lead.wonAt),
    cancelledOn: dateOnly(lead.cancelledAt),
    estimatedStart: lead.estimatedStart ?? '',
    estimatedLaunch: lead.estimatedLaunch ?? '',
    launchedOn: lead.launchedOn ?? '',
    billingStartsOn: lead.billingStartsOn ?? '',
    managed: lead.managed ? 'yes' : 'no',
    followUpOn: lead.followUpOn ?? '',
  }
  const [form, setForm] = useState(initial)
  const [saving, setSaving] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // Sends only what you changed.
  async function submit(e) {
    e.preventDefault()
    const changes = {}
    for (const [key, value] of Object.entries(form)) {
      if (value === initial[key]) continue
      if (key === 'buildFee' || key === 'monthlyFee') changes[key] = Number(value)
      else if (key === 'managed') changes.managed = value === 'yes'
      else changes[key] = value
    }
    if (!Object.keys(changes).length) return onClose()
    setSaving(true)
    const ok = await onSave(changes)
    setSaving(false)
    if (ok) onClose()
  }

  const input = (key, label, props = {}) => (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      <input value={form[key]} onChange={set(key)} className={field} {...props} />
    </label>
  )

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      {part !== 'website' && <Section title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          {input('business', 'Business name', { maxLength: 120 })}
          {input('name', 'Full name', { required: Boolean(initial.name), maxLength: 100 })}
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Phone
            <PhoneInput defaultValue={initial.phone} onValue={(phone) => setForm((f) => ({ ...f, phone }))} required={Boolean(initial.phone)} className={field} />
          </label>
          {input('email', 'Email', { required: Boolean(initial.email), type: 'email', maxLength: 200 })}
          {input('website', 'Website they had before', { maxLength: 200 })}
        </div>
      </Section>}

      {part !== 'contact' && <>
      <Section title="Plan and billing">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Plan
            <select
              value={form.plan}
              onChange={(e) => {
                const prices = planPrices(plans, e.target.value)
                // Picking a plan fills in today's prices for it; edit them for a custom deal.
                setForm((f) => ({ ...f, plan: e.target.value, ...(prices && { buildFee: prices.buildFee, monthlyFee: prices.monthlyFee }) }))
              }}
              className={field}
            >
              <option value="">No plan</option>
              {plans.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {input('buildFee', 'Build fee ($)', { type: 'number', min: 0, max: 100000, step: 1 })}
          {input('monthlyFee', 'Monthly fee ($)', { type: 'number', min: 0, max: 100000, step: 1 })}
          {client && input('wonOn', part === 'website' ? 'Started on' : 'Client since', { type: 'date', required: true })}
          {lead.status === 'cancelled' && input('cancelledOn', 'Cancelled on', { type: 'date', required: true })}
          {client && (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Agreement
              <select value={form.managed} onChange={set('managed')} className={field}>
                <option value="yes">Managed website</option>
                <option value="no">Original terms (they own the website)</option>
              </select>
            </label>
          )}
          {client && form.managed === 'yes' && input('billingStartsOn', 'Monthly billing starts', { type: 'date' })}
        </div>
        {client && (
          <p className="mt-3 text-sm text-muted">
            {form.managed === 'yes'
              ? 'Leave “Monthly billing starts” empty to start at launch, or 30 days after review if that comes first. '
              : 'On the original terms, monthly billing counts from the day they started. '}
            Changing the agreement, fees or these dates changes their invoice list. Payments you recorded stay with each invoice.
          </p>
        )}
      </Section>

      <Section title="Their website and dates">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {client && input('siteName', 'Website name', { placeholder: siteName(lead), maxLength: 120 })}
          {input('domain', 'Their domain', { placeholder: 'theirbusiness.com', maxLength: 200 })}
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Website status
            <select value={form.siteStatus} onChange={set('siteStatus')} className={field}>
              <option value="">Not set</option>
              {SITE_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {input('estimatedStart', 'Estimated start', { type: 'date' })}
          {input('estimatedLaunch', 'Estimated launch', { type: 'date' })}
          {input('launchedOn', 'Launched on', { type: 'date' })}
          {!client && input('followUpOn', 'Follow up on', { type: 'date' })}
        </div>
      </Section>
      </>}

      {/* On phones the buttons stay in reach at the bottom of the screen, above the tab bar. */}
      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-10 -mx-4 flex items-center justify-end gap-3 border-t border-line bg-bg/90 px-4 py-3 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <button type="button" onClick={onClose} className={quiet}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={primary}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  )
}
