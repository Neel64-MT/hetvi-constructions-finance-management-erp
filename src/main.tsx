import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { PageLoadingProvider } from './context/PageLoadingContext'
import { ToastProvider } from './components/Toast'
import './styles/theme.css'

// Keep focused number inputs stable — mouse wheel must not change their value
document.addEventListener(
  'wheel',
  (e) => {
    const t = e.target
    if (t instanceof HTMLInputElement && t.type === 'number' && document.activeElement === t) {
      e.preventDefault()
    }
  },
  { passive: false },
)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {/* HashRouter works on shared hosting without Apache rewrite rules */}
    <HashRouter>
      <ToastProvider>
        <AuthProvider>
          <PageLoadingProvider>
            <App />
          </PageLoadingProvider>
        </AuthProvider>
      </ToastProvider>
    </HashRouter>
  </React.StrictMode>,
)
