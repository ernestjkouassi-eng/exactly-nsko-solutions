import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { domAnimation, LazyMotion } from 'framer-motion'
import '@fontsource/bricolage-grotesque/latin-700.css'
import '@fontsource-variable/geist/index.css'
import '@fontsource-variable/geist-mono/index.css'
import './styles/app.css'
import { App } from './App'
import { initBackend } from './lib/api'
import { ToastProvider } from './lib/toast'
import { AuthProvider } from './lib/auth'
import { BASE_PATH } from './config'

void initBackend().then((sample) => {
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <BrowserRouter basename={BASE_PATH}>
        <LazyMotion features={domAnimation} strict>
          <ToastProvider>
            <AuthProvider sample={sample}>
              <App />
            </AuthProvider>
          </ToastProvider>
        </LazyMotion>
      </BrowserRouter>
    </StrictMode>,
  )
})
