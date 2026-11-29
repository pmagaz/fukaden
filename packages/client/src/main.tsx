import { sounds } from './audio/sound.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { applyTheme } from './board/theme.ts';
import './styles.css';

// Browsers only allow audio after a user gesture; unlock it on the first one.
for (const type of ['pointerdown', 'keydown'] as const) {
  window.addEventListener(type, () => sounds.unlock(), { passive: true });
}

// Every DOM button, checkbox and radio clicks; board controls play their own sounds.
document.addEventListener('click', (e) => {
  const control = e.target instanceof Element && e.target.closest('button, input');
  if (!(control instanceof HTMLElement) || control.matches('input[type="range"]')) return;
  // Some choices have a sound of their own.
  const own = control.dataset['sound'];
  sounds.play(own === 'modeSelection' || own === 'classSelection' ? own : 'click');
});

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

applyTheme(document);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
