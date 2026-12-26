import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { Component, type ReactNode } from 'react'
import App from './app/App'
import './style.css'

class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className="empty">
        Arsip belum bisa dibuka.
        <button className="action" onClick={() => location.assign('/')}>
          Muat ulang
        </button>
      </main>
    ) : (
      this.props.children
    )
  }
}
history.scrollRestoration = 'manual'
if (import.meta.env.MODE === 'android') document.documentElement.dataset.app = ''
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </Boundary>,
)
