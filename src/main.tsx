import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline support: caches the app (and the Stockfish engine) after the first visit.
// Skipped when the app is embedded in another page (iframes often block service workers).
const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })();
if ('serviceWorker' in navigator && import.meta.env.PROD && !embedded) {
  registerSW({ immediate: true });
}
