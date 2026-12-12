import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { captureRefFromUrl } from './lib/supabase'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { AppLoginBridge } from './ui/AppLoginBridge'
import { appLoginNonce } from './lib/nativeLogin'
import { Capacitor } from '@capacitor/core'
import { initInstall } from './lib/install'

captureRefFromUrl()
initInstall()

// A file from an older deploy failed to load. Never preventDefault here: that makes Vite resolve the
// import with `undefined`, and React then crashes on «reading 'default'» before the reload lands.
// The error goes on to lazyRetry, which retries and then reloads once with a promise that never settles.
window.addEventListener('vite:preloadError', () => {})

// Chrome tab opened by the Android app for «ادخل بجوجل»: only Google's button, then back to the app.
const appLogin = Capacitor.isNativePlatform() ? null : appLoginNonce()

// DEV-only screenshot harness (#preview=…): tree-shaken out of production builds.
if (import.meta.env.DEV && location.hash.startsWith('#preview=')) {
  void import('./dev/Preview').then(({ Preview }) => createRoot(document.getElementById('root')!).render(<Preview />))
} else
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {appLogin ? <AppLoginBridge nonce={appLogin} /> : <App />}
    </ErrorBoundary>
  </StrictMode>,
)
