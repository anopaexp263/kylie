import React from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './index.css'

// PWA: register the service worker; new versions install in the background.
registerSW({ immediate: true })

const root = document.getElementById('root')

createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
