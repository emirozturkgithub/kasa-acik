import React from 'react'
import { Icon } from './Icons'

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary">
          <div className="panel error-boundary-card" role="alert">
            <div className="error-boundary-head">
              <Icon k="alert" size={20} />
              <h2>Arayüz veya 3D sahne yüklenemedi</h2>
            </div>
            <p>{this.state.message || 'Tarayıcı WebGL veya çalışma zamanı hatası oluştu.'}</p>
            <div className="actions">
              <button type="button" className="primary" onClick={() => window.location.reload()}>
                <Icon k="rotateCcw" size={15} /> Sayfayı Yenile
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
