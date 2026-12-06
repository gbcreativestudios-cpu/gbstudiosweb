import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import Lenis from 'lenis';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* One smooth, non-bouncy default for every animation (explicit transitions still win). */}
    <MotionConfig transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}>
      <App />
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
