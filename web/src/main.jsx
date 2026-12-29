import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import LegalPage from './pages/LegalPage.jsx'
import PayPage from './pages/PayPage.jsx'
import SignUpPage from './pages/SignUpPage.jsx'

// Each HTML file sets data-page on #root, so every page shares this one entry point. The admin and portal are big, so
// only their own pages download them.
const pages = {
  home: App,
  pay: PayPage,
  admin: () => import('./admin/AdminPage.jsx'),
  signup: SignUpPage,
  login: () => <SignUpPage start="login" />,
  portal: () => import('./portal/PortalPage.jsx'),
  terms: () => <LegalPage which="terms" />,
  privacy: () => <LegalPage which="privacy" />,
}
const root = document.getElementById('root')
const page = root.dataset.page
const Page = ['admin', 'portal'].includes(page) ? (await pages[page]()).default : (pages[page] ?? App)

createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
)
