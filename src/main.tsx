import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './lib/auth'
import { configProblem } from './lib/supabase'
import { ToastProvider } from './components/Toast'
import ErrorBoundary from './components/ErrorBoundary'
import ConfigError from './components/ConfigError'
import NetworkBanner from './components/NetworkBanner'
import GlobalErrors from './components/GlobalErrors'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      {configProblem ? <ConfigError problem={configProblem} /> : (
        <BrowserRouter>
          <ToastProvider>
            <AuthProvider>
              <GlobalErrors />
              <NetworkBanner />
              <App />
            </AuthProvider>
          </ToastProvider>
        </BrowserRouter>
      )}
    </ErrorBoundary>
  </React.StrictMode>,
)
