import { useEffect, useState } from 'react'
import BookCallDialog from './components/BookCallDialog.jsx'
import Hero from './components/Hero.jsx'
import HeroBackdrop from './components/HeroBackdrop.jsx'
import Layout from './components/Layout.jsx'
import { About, Faq, Pricing } from './components/Sections.jsx'
import Showcase from './components/Showcase.jsx'

export default function App() {
  const [starting, setStarting] = useState(false)
  const [plan, setPlan] = useState('')
  // Plan cards pass their plan name; other buttons pass a click event, which means "no plan chosen".
  const start = (planName) => {
    setPlan(typeof planName === 'string' ? planName : '')
    setStarting(true)
  }

  useEffect(() => {
    // Other pages link to /#start to open the form here.
    if (location.hash === '#start') {
      setStarting(true)
      history.replaceState(null, '', location.pathname)
    } else if (location.hash) {
      // The browser tries to jump to /#pricing before React has drawn the section, so jump again now.
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    }

    // Press "B" anywhere (except while typing) to book a call.
    function onKey(e) {
      if (e.key.toLowerCase() !== 'b' || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return
      e.preventDefault()
      setPlan('')
      setStarting(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <Layout onStart={start} backdrop={<HeroBackdrop />}>
      <main>
        <Hero onStart={start} />
        <Pricing onStart={start} />
        <About />
        <Showcase />
        <Faq />
      </main>
      <BookCallDialog open={starting} plan={plan} onClose={() => setStarting(false)} />
    </Layout>
  )
}
