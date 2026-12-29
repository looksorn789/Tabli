import { useEffect, useRef, useState } from 'react'
import { Activity, Building2, Eye, EyeOff, LayoutList, KeyRound, LifeBuoy, Lock, Mail, MessageCircle, Upload, UserRound, X } from 'lucide-react'
import Logo from '../components/Logo.jsx'
import SpaceScene from '../components/SpaceScene.jsx'
import { auth, portal } from '../portal/api.js'

// Sign up, confirm the emailed code, log in, and choose a new password: one page with the same picture beside it.

const MIN_PASSWORD = 8

// What an account gives you. Mark a line TODO if it isn't built yet: deploy.ps1 won't publish the portal until none are.
const perks = [
  [Activity, 'See your website’s progress'],
  [LayoutList, 'Pick your plan'],
  [Upload, 'Send edits and files for your website'],
  [MessageCircle, 'Live chat with us'],
  [LifeBuoy, 'Get help from our support team'],
]

// Shown over the picture on wide screens, and under the heading on phones.
function Perks({ className }) {
  return (
    <div className={className}>
      <p className="font-semibold">Sign up free to:</p>
      <ul className="mt-3 flex flex-col gap-2.5 text-[15px] text-[#e4dcff]">
        {perks.map(([Icon, text]) => (
          <li key={text} className="flex items-center gap-3">
            <Icon className="size-[18px] shrink-0 text-violet-300" aria-hidden="true" />
            {text}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Field({ label, icon: Icon, hint, action, id = '', ...input }) {
  const fieldId = `${id}${input.name}`
  const hintId = hint && `${fieldId}-hint`
  return (
    <div>
      <label htmlFor={fieldId} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative mt-1.5">
        <Icon className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-[#a99bc9]" />
        <input
          id={fieldId}
          required
          aria-describedby={hintId}
          className={`h-12 w-full rounded-xl border border-white/10 bg-[#241044] pl-11 text-base text-white transition outline-none placeholder:text-[#a99bc9] focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 ${action ? 'pr-12' : 'pr-3.5'}`}
          {...input}
        />
        {action}
      </div>
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-[#b7abd1]">
          {hint}
        </p>
      )}
    </div>
  )
}

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
    <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
  </svg>
)

const FacebookIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#1877F2" />
    <path fill="#fff" d="M16.67 15.47 17.2 12h-3.33V9.75c0-.95.47-1.87 1.96-1.87h1.51V4.92s-1.37-.23-2.68-.23c-2.74 0-4.53 1.66-4.53 4.67V12H7.08v3.47h3.05V24h3.74v-8.53h2.8Z" />
  </svg>
)

const button =
  'h-12 rounded-xl bg-gradient-to-r from-violet-700 to-sky-700 font-semibold transition hover:brightness-115 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 disabled:opacity-60'
const link = 'text-violet-300 underline-offset-2 hover:underline'

function PasswordField({ label = 'Password', ...props }) {
  const [shown, setShown] = useState(false)
  return (
    <Field
      label={label}
      name="password"
      type={shown ? 'text' : 'password'}
      icon={Lock}
      maxLength={128}
      placeholder="Password"
      action={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-[#b7abd1] transition hover:text-white focus-visible:outline-2 focus-visible:outline-violet-400"
        >
          {shown ? <Eye className="size-[18px]" /> : <EyeOff className="size-[18px]" />}
        </button>
      }
      {...props}
    />
  )
}

const newPassword = { autoComplete: 'new-password', minLength: MIN_PASSWORD, hint: `At least ${MIN_PASSWORD} characters.` }
const EmailField = (props) => (
  <Field label="Email" name="email" type="email" icon={Mail} autoComplete="email" maxLength={200} placeholder="yourname@example.com" {...props} />
)
const CodeField = () => (
  <Field label="6-digit code" name="code" icon={KeyRound} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} placeholder="123456" autoFocus />
)

// Only the ways that are set up (see OAUTH_PROVIDERS in the API) get a button.
function SocialButtons({ providers, verb }) {
  const shown = [
    ['Google', GoogleIcon],
    ['Facebook', FacebookIcon],
  ].filter(([name]) => providers.includes(name))
  if (!shown.length) return null
  return (
    <>
      <p className="mt-6 text-sm text-[#b7abd1]">{verb} with</p>
      <div className={`mt-2 grid gap-3 ${shown.length > 1 ? 'grid-cols-2' : ''}`}>
        {shown.map(([name, Icon]) => (
          <a
            key={name}
            href={`/api/auth/oauth/${name.toLowerCase()}`}
            className="flex h-11 items-center justify-center gap-2.5 rounded-xl bg-[#3a1d66] text-sm font-medium transition hover:bg-[#482580] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            <Icon />
            {name}
          </a>
        ))}
      </div>
      <div className="mt-5 flex items-center gap-4 text-sm text-[#b7abd1] before:h-px before:flex-1 before:bg-white/15 after:h-px after:flex-1 after:bg-white/15">
        or
      </div>
    </>
  )
}

// Remembers an unfinished sign-up in this browser for a week, so they can pick it up again. Never the password.
const SAVED = 'tabli-signup'
const unfinished = {
  read() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED))
      return saved?.at > Date.now() - 7 * 24 * 60 * 60 * 1000 ? saved : null
    } catch {
      return null
    }
  },
  save({ firstName, lastName, business, email }) {
    try {
      localStorage.setItem(SAVED, JSON.stringify({ firstName, lastName, business, email: email.trim().toLowerCase(), at: Date.now() }))
    } catch {
      // Private browsing: they just type it again.
    }
  },
  clear() {
    try {
      localStorage.removeItem(SAVED)
    } catch {
      // Nothing was saved.
    }
  },
}

const NameFields = ({ id, from }) => (
  <>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={id} label="First name" name="firstName" icon={UserRound} autoComplete="given-name" maxLength={50} placeholder="First name" defaultValue={from?.firstName} />
      <Field id={id} label="Last name" name="lastName" icon={UserRound} autoComplete="family-name" maxLength={50} placeholder="Last name" defaultValue={from?.lastName} />
    </div>
    <Field id={id} label="Business name (optional)" required={false} name="business" icon={Building2} autoComplete="organization" maxLength={120} placeholder="Business name" defaultValue={from?.business} />
  </>
)

// `error` is { message, code }. An address that's already registered comes with a way to log in.
const ErrorText = ({ error, onLogIn }) => (
  <p role="alert" className="text-center text-sm text-rose-300 empty:hidden">
    {error?.message}
    {error?.code === 'REGISTERED' && (
      <>
        {' '}
        <button type="button" onClick={onLogIn} className="font-semibold underline underline-offset-2 hover:text-white">
          Try logging in?
        </button>
      </>
    )}
  </p>
)

// The pop-up for an earlier sign-up that never got its code entered. `from` has their details, and their password
// if they just typed the right one.
function FinishDialog({ from, busy, error, onSubmit, onClose, onLogIn, onHaveCode, onStartOver }) {
  const ref = useRef(null)
  const title = useRef(null)
  useEffect(() => {
    ref.current.showModal()
    title.current.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="finish-title"
      className="m-auto max-h-[94svh] w-[min(94vw,30rem)] overflow-y-auto rounded-3xl border border-violet-400/40 bg-gradient-to-b from-[#2b0f5c] to-[#170538] p-0 text-white shadow-[0_0_90px_-10px_rgb(139_92_246/0.65)] backdrop:bg-[#0d0322]/75 backdrop:backdrop-blur-sm"
    >
      <div className="relative isolate px-5 pt-24 pb-6 sm:px-8 sm:pb-7">
        <SpaceScene className="absolute inset-x-0 top-0 -z-10 h-36 w-full [mask-image:linear-gradient(#000_35%,transparent)]" />
        <h2 ref={title} id="finish-title" tabIndex={-1} className="font-logo text-2xl leading-tight font-bold tracking-tight uppercase outline-none">
          Finish signing up your{' '}
          <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">previous account?</span>
        </h2>
        <p className="mt-2 text-[15px] text-[#d5cbe8]">Here are your details. Change anything you like, and we'll email you a new code.</p>
        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4">
          <NameFields id="finish-" from={from} />
          <EmailField id="finish-" defaultValue={from.email} />
          {!from.password && <PasswordField id="finish-" autoComplete="current-password" hint="The one you chose when you started." />}
          <button type="submit" disabled={busy} className={`mt-1 ${button}`}>
            {busy ? 'One moment…' : 'Send me a code'}
          </button>
          <ErrorText error={error} onLogIn={onLogIn} />
        </form>
        <p className="mt-4 flex justify-center gap-5 text-sm">
          <button type="button" onClick={onHaveCode} className={`font-medium ${link}`}>
            I have a code
          </button>
          <button type="button" onClick={onStartOver} className={`font-medium ${link}`}>
            Start over
          </button>
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-[#12032b]/60 transition hover:bg-[#12032b] focus-visible:outline-2 focus-visible:outline-violet-400"
        >
          <X className="size-5" />
        </button>
      </div>
    </dialog>
  )
}

const titles = { signup: 'Sign up', login: 'Log in', verify: 'Check your email', change: 'Change email', forgot: 'Reset password', reset: 'New password' }

// A sign-up link you sent a client fills in the address you have for them, so their account links to their plan.
const invited = () => new URLSearchParams(location.hash.slice(1)).get('email')?.trim().toLowerCase() ?? ''

// `start` is 'signup' or 'login', depending on the address.
export default function SignUpPage({ start = 'signup' }) {
  const [step, setStep] = useState(start) // signup | login | verify | change | forgot | reset
  const [finish, setFinish] = useState(() => {
    const saved = start === 'signup' ? unfinished.read() : null
    return invited() && saved?.email !== invited() ? null : saved
  }) // an unfinished sign-up, shown in the pop-up
  const [returning, setReturning] = useState(false) // logged in before confirming their email
  const [round, setRound] = useState(0) // starting over empties the form
  const [email, setEmail] = useState(invited)
  const [password, setPassword] = useState('') // kept only until the code is confirmed, to log them in with it
  const [details, setDetails] = useState(null) // what they signed up with, to send the code to another address
  const [error, setError] = useState(() => ({ message: new URLSearchParams(location.search).get('error') }))
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [providers, setProviders] = useState([])

  useEffect(() => {
    if (location.search || location.hash) history.replaceState(null, '', location.pathname)
    auth('options').then((o) => setProviders(o.providers), () => {})
    // Already logged in? Go straight to the portal.
    portal().then(() => location.replace('/portal'), () => {})
  }, [])

  const goTo = (next) => {
    setStep(next)
    setFinish(null)
    setReturning(false)
    setError(null)
    setNotice('')
  }

  async function run(work, tried) {
    setBusy(true)
    setError(null)
    setNotice('')
    try {
      await work()
    } catch (err) {
      setError({ message: err.message, code: err.code, email: tried })
    } finally {
      setBusy(false)
    }
  }

  const follow = ({ next }) => {
    if (next === 'portal' || next === 'login') unfinished.clear()
    if (next === 'portal') location.assign('/portal')
    else goTo(next)
  }
  // Signs up. If the address was used before and the password is right, the API logs them in or hands back their
  // unfinished sign-up, which opens the pop-up.
  async function signUp(form, again) {
    const { next, details: earlier } = await auth('signup', { ...form, again })
    if (next === 'finish') {
      setFinish({ ...earlier, password: form.password })
      return
    }
    if (next === 'verify') {
      unfinished.save(form)
      setEmail(form.email)
      setDetails(form)
      setPassword(form.password)
    }
    follow({ next })
  }
  const closeFinish = () => {
    setFinish(null)
    setError(null)
  }
  const startOver = () => {
    unfinished.clear()
    setEmail('')
    setPassword('')
    setDetails(null)
    setRound((r) => r + 1)
    goTo('signup')
  }
  // They already have the code. Without the password, they log in after confirming it.
  const haveCode = () => {
    setEmail(finish.email)
    setPassword(finish.password ?? '')
    setDetails(finish)
    goTo('verify')
  }
  const logInInstead = () => {
    setEmail(error.email)
    goTo('login')
  }

  const submit = (e) => {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.currentTarget))
    run(async () => {
      if (finish) {
        await signUp({ password: finish.password, ...form }, true)
      } else if (step === 'signup') {
        await signUp(form)
      } else if (step === 'change') {
        await signUp({ ...details, password, email: form.email }, true)
      } else if (step === 'login') {
        setEmail(form.email)
        try {
          follow(await auth('login', form))
        } catch (err) {
          if (err.code !== 'UNVERIFIED') throw err
          setPassword(form.password)
          setDetails(null)
          await auth('resend', { email: form.email })
          goTo('verify')
          setReturning(true)
        }
      } else if (step === 'verify') {
        follow(await auth('verify', { email, password: password || undefined, ...form }))
      } else if (step === 'forgot') {
        setEmail(form.email)
        follow(await auth('forgot', form))
      } else {
        follow(await auth('reset', { email, ...form }))
      }
    }, form.email)
  }
  const sendAgain = () =>
    run(async () => {
      await auth(step === 'reset' ? 'forgot' : 'resend', { email })
      setNotice('We sent a new code. Only the newest one works.')
    })

  const entry = step === 'signup' || step === 'login'
  const buttonText = { signup: 'Sign up', login: 'Log in', verify: 'Confirm email', change: 'Send code', forgot: 'Send code', reset: 'Save and log in' }[step]

  return (
    // Always dark, whichever theme the visitor picked: the night sky needs it.
    <main className="grid min-h-svh bg-[#12032b] text-white [--accent:#a78bfa] [--fg:#fff] [color-scheme:dark] lg:grid-cols-[1.2fr_1fr]">
      <section className="relative isolate flex h-60 flex-col justify-between overflow-hidden p-5 sm:h-72 sm:p-8 lg:sticky lg:top-0 lg:h-svh lg:p-10">
        <SpaceScene className="absolute inset-0 -z-10 size-full" />
        {/* Blends the picture into the form: downwards on phones, sideways on wide screens. */}
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent from-50% to-[#12032b] lg:bg-gradient-to-r lg:from-75%" />
        {/* Darkens the bottom so the text over the picture stays easy to read. */}
        <div className="absolute inset-x-0 bottom-0 -z-10 hidden h-1/2 bg-gradient-to-t from-[#12032b]/90 to-transparent lg:block" />
        <div>
          <Logo />
        </div>
        <div>
          <p className="font-logo text-2xl leading-tight font-bold tracking-tight uppercase sm:text-3xl xl:text-4xl">
            Start your
            <span className="block bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              adventure!
            </span>
          </p>
          <Perks className="mt-5 hidden lg:block" />
        </div>
      </section>

      <section className="flex items-center justify-center px-5 pt-4 pb-10 sm:px-10 lg:py-10">
        <div className="w-full max-w-md">
          <h1 className="font-logo text-3xl font-bold tracking-tight uppercase sm:text-4xl">{returning ? 'Finish setting up your account' : titles[step]}</h1>
          {step === 'signup' && <Perks className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4 lg:hidden" />}
          {step === 'verify' && (
            <p className="mt-4 text-[15px] text-[#d5cbe8]">
              We sent a code to <strong className="font-semibold text-white">{email}</strong>. Enter it here to finish. It can take a minute, and may be in spam.
            </p>
          )}
          {step === 'change' && <p className="mt-4 text-[15px] text-[#d5cbe8]">Enter the right address and we'll send a new code there.</p>}
          {step === 'forgot' && <p className="mt-4 text-[15px] text-[#d5cbe8]">We'll email you a code to choose a new password.</p>}
          {step === 'reset' && (
            <p className="mt-4 text-[15px] text-[#d5cbe8]">
              If <strong className="font-semibold text-white">{email}</strong> has an account, we sent it a code.
            </p>
          )}

          {entry && <SocialButtons providers={providers} verb={step === 'signup' ? 'Register' : 'Log in'} />}

          {/* key: each step starts with empty fields. */}
          <form key={`${step}${round}`} onSubmit={submit} className="mt-6 flex flex-col gap-4">
            {step === 'signup' && <NameFields from={details} />}
            {(entry || step === 'change' || step === 'forgot') && <EmailField defaultValue={email} />}
            {(step === 'verify' || step === 'reset') && <CodeField />}
            {step === 'signup' && <PasswordField {...newPassword} />}
            {step === 'login' && <PasswordField autoComplete="current-password" />}
            {step === 'reset' && <PasswordField label="New password" {...newPassword} />}
            {step === 'login' && (
              <button type="button" onClick={() => goTo('forgot')} className={`-mt-1 self-end text-sm ${link}`}>
                Forgot password?
              </button>
            )}

            <button type="submit" disabled={busy} className={`mt-1 ${button}`}>
              {busy ? 'One moment…' : buttonText}
            </button>
            {!finish && <ErrorText error={error} onLogIn={logInInstead} />}
            <p role="status" className="text-center text-sm text-emerald-300 empty:hidden">
              {notice}
            </p>
          </form>

          {step === 'signup' && (
            <p className="mt-4 text-xs leading-relaxed text-[#b7abd1]">
              By creating an account, you agree to our{' '}
              <a href="/terms" target="_blank" rel="noopener" className={link}>
                Terms of Service
              </a>{' '}
              and{' '}
              <a href="/privacy" target="_blank" rel="noopener" className={link}>
                Privacy Policy
              </a>
              .
            </p>
          )}
          <p className="mt-5 text-center text-sm">
            {step === 'signup' && (
              <>
                Already have an account?{' '}
                <a href="/login" className={`font-medium ${link}`}>
                  Log in
                </a>
              </>
            )}
            {step === 'login' && (
              <>
                New here?{' '}
                <a href="/signup" className={`font-medium ${link}`}>
                  Sign up free
                </a>
              </>
            )}
            {(step === 'verify' || step === 'reset') && (
              <button type="button" disabled={busy} onClick={sendAgain} className={`font-medium ${link}`}>
                Send a new code
              </button>
            )}
            {step === 'verify' && details && password && (
              <button type="button" disabled={busy} onClick={() => goTo('change')} className={`ml-5 font-medium ${link}`}>
                Change email
              </button>
            )}
            {!entry && (
              <button type="button" onClick={() => goTo(step === 'change' ? 'verify' : start)} className={`font-medium ${link} ${step === 'forgot' || step === 'change' ? '' : 'ml-5'}`}>
                Back
              </button>
            )}
          </p>
        </div>
      </section>
      {finish && (
        <FinishDialog from={finish} busy={busy} error={error} onSubmit={submit} onClose={closeFinish} onLogIn={logInInstead} onHaveCode={haveCode} onStartOver={startOver} />
      )}
    </main>
  )
}
