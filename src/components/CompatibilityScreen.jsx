import { TAGLINE, APP_VERSION } from '../constants'

/**
 * Friendly full-screen message shown when Kylie can't run on this browser.
 * Never a bare technical error — but dev mode exposes the details.
 */

function FriendlyCloud() {
  return (
    <div className="compat-cloud" aria-hidden="true">
      <svg viewBox="0 0 480 300">
        <defs>
          <linearGradient id="compatGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dbeafe" />
            <stop offset="35%" stopColor="#60a5fa" />
            <stop offset="65%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        <g>
          <ellipse cx="240" cy="232" rx="175" ry="62" fill="url(#compatGrad)" opacity="0.85" />
          <circle cx="62" cy="228" r="45" fill="url(#compatGrad)" />
          <circle cx="95" cy="215" r="68" fill="url(#compatGrad)" />
          <circle cx="160" cy="180" r="85" fill="url(#compatGrad)" />
          <circle cx="235" cy="165" r="95" fill="url(#compatGrad)" />
          <circle cx="310" cy="182" r="82" fill="url(#compatGrad)" />
          <circle cx="370" cy="212" r="62" fill="url(#compatGrad)" />
          <circle cx="398" cy="230" r="48" fill="url(#compatGrad)" />
        </g>
      </svg>
    </div>
  )
}

export function CompatibilityScreen({ diagnostics, onRetry }) {
  const missing = [
    !diagnostics?.webgpu?.adapter
      ? 'WebGPU (hardware acceleration)'
      : null,
    !diagnostics?.secureContext ? 'A secure (HTTPS) connection' : null
  ].filter(Boolean)

  return (
    <div className="compat">
      <FriendlyCloud />
      <h1 className="compat-title">Kylie needs WebGPU to run her AI locally.</h1>
      <p className="compat-body">
        Kylie doesn't send your words to any server — her brain lives on your
        device. That needs WebGPU, which this browser or device doesn't expose
        right now.
      </p>
      {missing.length > 0 && (
        <p className="compat-missing">
          Missing: {missing.join(' · ')}
        </p>
      )}
      <ul className="compat-tips">
        <li>Try a recent version of <strong>Chrome</strong> or <strong>Edge</strong> on desktop or Android.</li>
        <li>Make sure hardware acceleration is enabled in the browser settings.</li>
        <li>On desktop, check <code>chrome://gpu</code> (Chrome) or <code>about:gpu</code> (Edge) for "WebGPU".</li>
        <li>If you're in a private/incognito window, switch to a normal window.</li>
      </ul>
      <button type="button" className="btn btn--primary" onClick={onRetry}>
        Try again
      </button>

      {import.meta.env.DEV && diagnostics && (
        <details className="compat-details">
          <summary>Technical details (dev)</summary>
          <pre>{JSON.stringify(diagnostics, null, 2)}</pre>
        </details>
      )}

      <p className="compat-foot">
        {TAGLINE} · Kylie v{APP_VERSION}
      </p>
    </div>
  )
}
