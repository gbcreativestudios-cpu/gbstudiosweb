import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import Lenis from 'lenis';
import App from './App.jsx';
import './index.css';

// Safety net: if anything on a page crashes, show a reload message instead of a
// blank screen. The error is still logged to the console for debugging.
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error, info) { console.error('Page crashed:', error, info); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, background: '#050505', color: '#fff', fontFamily: 'system-ui, sans-serif', padding: 24, textAlign: 'center' }}>
        <p style={{ fontSize: 20, fontWeight: 600 }}>Something went wrong loading this page.</p>
        <button onClick={() => location.reload()} style={{ padding: '12px 28px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.3)', background: 'transparent', color: '#fff', fontSize: 15, cursor: 'pointer' }}>Reload</button>
      </div>
    );
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* One smooth, non-bouncy default for every animation (explicit transitions still win). */}
    <MotionConfig transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}>
      <ErrorBoundary><App /></ErrorBoundary>
    </MotionConfig>
  </React.StrictMode>
);

// Smooth, eased page scrolling (skipped for visitors who prefer reduced motion).
try {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    window.__lenis = lenis; // lets overlays pause page scrolling while open
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
} catch (e) {}
