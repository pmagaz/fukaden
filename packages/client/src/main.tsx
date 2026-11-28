import { sounds } from './audio/sound.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import './styles.css';

// Browsers only allow audio after a user gesture; unlock it on the first one.
for (const type of ['pointerdown', 'keydown'] as const) {
  window.addEventListener(type, () => sounds.unlock(), { passive: true });
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
