import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { captureRefFromUrl } from './lib/supabase'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { reloadOnce } from './lib/lazy'

captureRefFromUrl()

// A file from an older deploy failed to load (Vite tells us): reload once to get the new version.
window.addEventListener('vite:preloadError', (e) => {
  if (reloadOnce()) e.preventDefault()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
