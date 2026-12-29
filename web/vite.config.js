import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const pages = ['pay', 'admin', 'terms', 'privacy']
// The customer portal. It always opens under `npm run dev`, but is left out of the live site unless
// CUSTOMER_PORTAL=on is in the env file you deploy with (deploy.ps1 passes it here).
const portal = ['signup', 'login', 'portal']
const portalOn = process.env.CUSTOMER_PORTAL === 'on'

// Serve /pay, /admin, /terms and /privacy like the live site does (there, deploy.ps1 uploads them without .html).
function cleanUrls() {
  const rewrite = (req, _res, next) => {
    const [path, query] = req.url.split('?')
    if ([...pages, ...portal].includes(path.slice(1))) req.url = `${path}.html${query ? `?${query}` : ''}`
    next()
  }
  return {
    name: 'clean-urls',
    // Braces matter: a function returned from these hooks would be run by Vite as a post-startup hook.
    configureServer(server) {
      server.middlewares.use(rewrite)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite)
    },
  }
}

export default defineConfig({
  define: { __CUSTOMER_PORTAL__: JSON.stringify(portalOn) },
  plugins: [react(), tailwindcss(), cleanUrls()],
  build: {
    rollupOptions: {
      input: Object.fromEntries(['index', ...pages, ...(portalOn ? portal : [])].map((p) => [p, `${p}.html`])),
    },
  },
  // In production CloudFront sends /api to the Lambda, so the site always calls a relative /api.
  server: { proxy: { '/api': process.env.API_URL || 'http://localhost:4000' } },
})
