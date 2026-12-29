import Logo from '../components/Logo.jsx'
import { Card, Problem, field, label, primary, useTask } from './ui.jsx'

// Shown once, after someone signs up with Google: it gives us a name, but not their business.
export default function Welcome({ account, save, logOut }) {
  const { busy, error, run } = useTask()
  return (
    <div className="mx-auto flex min-h-svh max-w-md flex-col justify-center px-4 py-10">
      <Logo />
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">One last step</h1>
      <p className="mt-1 mb-6 text-muted">Check your name, and add your business if you have one.</p>
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const form = Object.fromEntries(new FormData(e.currentTarget))
            run(() => save('/details', 'POST', form))
          }}
          className="flex flex-col gap-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>
              First name
              <input name="firstName" required maxLength={50} defaultValue={account.firstName} autoComplete="given-name" className={field} />
            </label>
            <label className={label}>
              Last name
              <input name="lastName" required maxLength={50} defaultValue={account.lastName} autoComplete="family-name" className={field} />
            </label>
          </div>
          <label className={label}>
            <span>
              Business name <span className="font-normal text-muted">(optional)</span>
            </span>
            <input name="business" maxLength={120} autoComplete="organization" className={field} />
          </label>
          <Problem>{error}</Problem>
          <button type="submit" disabled={busy} className={primary}>
            {busy ? 'Saving…' : 'Continue'}
          </button>
        </form>
      </Card>
      <p className="mt-5 text-center text-sm text-muted">
        Signed in as {account.email}.{' '}
        <button type="button" onClick={logOut} className="font-medium text-accent hover:underline">
          Not you?
        </button>
      </p>
    </div>
  )
}
