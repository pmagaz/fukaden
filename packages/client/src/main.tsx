import { isSoundName } from './audio/samples.ts';
import { sounds } from './audio/sound.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { animateWhenHidden } from './animation/background.ts';
import { App } from './app.tsx';
import { applyTheme } from './board/theme.ts';
import { applyMenuBackground } from './menu-background.ts';
import './styles.css';

// Browsers only allow audio after a user gesture; unlock it on the first one.
sounds.prepare();
for (const type of ['pointerdown', 'pointerup', 'click', 'keydown'] as const) {
  window.addEventListener(type, () => sounds.unlock(), { passive: true });
}

// Choices in the menus that have a sound.
document.addEventListener('click', (e) => {
  const control = e.target instanceof Element && e.target.closest('button, input');
  const name = control instanceof HTMLElement ? control.dataset['sound'] : undefined;
  if (name && isSoundName(name)) sounds.play(name);
});

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

applyTheme(document);
applyMenuBackground(document);
animateWhenHidden(document);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
